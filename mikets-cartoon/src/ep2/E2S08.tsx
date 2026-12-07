import React from 'react';
import {C} from '../theme';
import {blink, ease} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {EgyptLand, Granary, LAND} from '../components/Egypt';
import {RachiBust} from '../components/RachiMedallion';
import {Yossef} from '../components/Yossef';
import {Flash, Tag, shots, voice} from '../scenes/common';
import {Kid} from './props';

// ÉPISODE 2 — SCÈNE 8 : la leçon, au coucher du soleil ; au loin, dix voyageurs approchent.
const GX = 1420;
const GY = 1980;

/** Silhouette d'un voyageur avec son bâton, à contre-jour. */
const Traveller: React.FC<{x: number; y: number; s: number; phase: number}> = ({x, y, s, phase}) => {
  const bob = Math.abs(Math.sin(phase)) * 4;
  const sw = Math.sin(phase) * 14;
  return (
    <g transform={`translate(${x},${y - bob}) scale(${s})`} fill="#2A1630">
      <path d={`M -6,0 L ${-8 - sw * 0.4},-60 L ${8 + sw * 0.4},-60 L 6,0 Z`} />
      <path d="M -26,-60 Q -30,-150 0,-160 Q 30,-150 26,-60 Z" />
      <circle cx={0} cy={-180} r={24} />
      <path d="M -24,-190 Q 0,-220 24,-190 L 30,-170 L -30,-170 Z" />
      <path d={`M -34,-40 L -40,-210`} stroke="#2A1630" strokeWidth={7} strokeLinecap="round" />
      <ellipse cx={22} cy={-120} rx={22} ry={28} />
    </g>
  );
};

export const E2S08 = makeScene({
  id: 'E2S08',
  world: {w: LAND.w, h: LAND.h},
  bg: '#5B3A8A',
  steps: [
    {id: 'r1', kind: 'line', audio: 'e2s08_01_rachi', tail: 10},
    {id: 'r2', kind: 'line', audio: 'e2s08_02_rachi', tail: 14},
    {id: 'r3', kind: 'line', audio: 'e2s08_03_rachi', tail: 20},
    {id: 'n1', kind: 'line', audio: 'e2s08_04_narrateur', tail: 100},
  ],
  camera: (m) =>
    shots(
      [
        [0, 'rachi'],
        [m.at('r2') - 1, 'rachi'],
        [m.at('r2') + 40, 'enfants'],
        [m.at('r3') - 1, 'enfants'],
        [m.at('r3') + 40, 'yossef'],
        [m.at('n1') - 1, 'yossef'],
        [m.at('n1') + 70, 'horizon'],
        [m.end, 'horizonPres'],
      ],
      {
        rachi: {l: [1150, 1600, 1900], p: [1200, 1600, 1150]},
        enfants: {l: [1400, 1600, 2100], p: [1480, 1650, 1237]},
        yossef: {l: [1500, 1550, 2200], p: [1600, 1650, 1237]},
        horizon: {l: [1500, 1250, 2300], p: [1900, 1300, 1237]},
        horizonPres: {l: [1700, 1220, 1900], p: [1950, 1250, 1100]},
      },
    ),
  render: (c) => {
    const {s} = c;
    const R2 = c.at('r2');
    const R3 = c.at('r3');
    const N = c.at('n1');
    const v = voice(c, ['r1', 'r2', 'r3']);
    const leave = ease(s, N - 4, N + 40, 0, 1);
    const rx = c.portrait ? 1110 : 760;
    const kidsIn = ease(s, R2 + 10, R2 + 90, 0, 1);
    const kidsWalk = s > R2 + 10 && s < R2 + 90 ? 1 : 0;
    const yIn = ease(s, R3 + 10, R3 + 50, 0, 1);
    const caravan = ease(s, N + 40, c.end, 0, 1);
    return (
      <g>
        <EgyptLand frame={s} abundance={1} sunset={1} granaries={1} />
        {/* les dix voyageurs, à l'horizon */}
        <g opacity={ease(s, N + 20, N + 60, 0, 1)}>
          {Array.from({length: 10}).map((_, i) => (
            <Traveller key={i} x={2560 - caravan * 700 + i * 80} y={LAND.horizon + 30 + (i % 2) * 12} s={0.62} phase={s * 0.18 + i * 0.7} />
          ))}
        </g>
        {/* le grand grenier plein */}
        <circle cx={GX} cy={GY - 260} r={300} fill="#FFE9A8" opacity={0.18 + 0.06 * Math.sin(s * 0.08)} />
        <Granary x={GX} y={GY} scale={2.3} full />
        {/* Menaché et Éphraïm, devenus deux petits garçons */}
        {kidsIn > 0 ? (
          <g>
            <Kid x={1720 + (1 - kidsIn) * 800} y={2080} scale={1.55} frame={s} tunic={C.lapis} dir={-1} walk={kidsWalk} walkPhase={s * 0.32} lookX={0.6} seed={1} />
            <Kid x={1930 + (1 - kidsIn) * 800} y={2120} scale={1.45} frame={s} tunic={C.red} dir={-1} walk={kidsWalk} walkPhase={s * 0.32 + 1.5} lookX={0.6} seed={2} />
          </g>
        ) : null}
        {/* Yossef près des greniers, face à l'horizon */}
        {yIn > 0 ? (
          <g opacity={yIn}>
            <Yossef x={2180} y={2170} scale={1.45} frame={s} pose={{royal: true, collar: 1, ring: true, head: -4, mood: 'smile', eyeOpen: blink(s, 1), lookX: s > N + 60 ? 0.9 : 0.5, lookY: -0.3, nearArm: [4, 6], farArm: [-6, -8]}} />
          </g>
        ) : null}
        {/* Rachi, sorti du médaillon */}
        {leave < 1 ? (
          <g transform={`translate(${rx},${1820 + leave * 900 + ease(s, 0, 24, 500, 0)}) scale(1.75)`}>
            <RachiBust frame={c.frame} open={v.m} speaking={v.on} lookX={s > R2 + 60 && s < R3 ? 0.8 : 0.3} wink={s > R3 + 250 && s < R3 + 264} />
          </g>
        ) : null}
      </g>
    );
  },
  overlay: (c) => (
    <>
      <Flash amount={ease(c.s, 0, 14, 1, 0)} color="#1E0F24" />
      <Tag c={c} text="Menaché" wx={1700} wy={1640} at={c.at('r2') + 95} duration={60} />
      <Tag c={c} text="Éphraïm" wx={2000} wy={1760} at={c.at('r2') + 110} duration={60} />
      <Flash amount={ease(c.s, c.end - 60, c.end - 4, 0, 1)} color="#000000" />
    </>
  ),
});
