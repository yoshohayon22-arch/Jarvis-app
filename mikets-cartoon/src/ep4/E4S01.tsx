import React from 'react';
import {C, STROKE} from '../theme';
import {blink, ease} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {Flash, Panel, Tag, pop, shots} from '../scenes/common';
import {ProvisionSack} from '../ep2/common';
import {TEN} from './characters';
import {Family, HALL, Hall, Menache, Placed, governor, talk} from './common';
import {HALL_SPOTS} from './E4S00';
import {W4} from './sets';

// ÉPISODE 4 — SCÈNE 1 : le marché de Yossef (42, 19-20).

export const MX = 1470;
export const MY = 1960;

/** Petite tente (icône) pour les illustrations. */
export const TentIcon: React.FC<{x: number; y: number; s?: number}> = ({x, y, s = 1}) => (
  <g transform={`translate(${x},${y}) scale(${s})`}>
    <path d="M -110,40 L -80,-70 Q 0,-100 80,-70 L 110,40 Z" fill="#4A3426" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
    <path d="M -30,40 L -18,-60 L 18,-60 L 30,40 Z" fill="#2A1A12" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
    {[-60, 60].map((sx) => (
      <path key={sx} d={`M ${sx},-76 L ${sx * 1.3},40`} stroke="#E8D9A8" strokeWidth={10} />
    ))}
  </g>
);

/** Fenêtre à barreaux (icône de prison). */
export const BarsIcon: React.FC<{x: number; y: number; s?: number}> = ({x, y, s = 1}) => (
  <g transform={`translate(${x},${y}) scale(${s})`}>
    <rect x={-70} y={-70} width={140} height={140} rx={18} fill="#3A3658" stroke={C.outline} strokeWidth={STROKE} />
    {[-35, 0, 35].map((bx) => (
      <rect key={bx} x={bx - 7} y={-70} width={14} height={140} fill="#15132A" />
    ))}
  </g>
);

export const Arrow: React.FC<{x: number; y: number; s?: number; rot?: number; color?: string}> = ({x, y, s = 1, rot = 0, color = C.gold}) => (
  <g transform={`translate(${x},${y}) rotate(${rot}) scale(${s})`}>
    <path d="M -40,-12 L 14,-12 L 14,-30 L 44,0 L 14,30 L 14,12 L -40,12 Z" fill={color} stroke={C.outline} strokeWidth={STROKE * 0.8} strokeLinejoin="round" />
  </g>
);

/** Les dix frères debout dans la salle (fatigués). */
export const hallTen = (c: Parameters<typeof talk>[0], ids: Record<string, string[]> = {}, over: (who: string, i: number) => object = () => ({})): Placed[] =>
  TEN.map((who, i) => {
    const [x, y] = HALL_SPOTS[who];
    return {who, x, y, s: 0.95, pose: talk(c, ids[who] ?? [], {brow: 'sad', mood: 'worried', lookX: 0.8, lookY: -0.2, ...over(who, i)}, i)};
  });

export const E4S01 = makeScene({
  id: 'E4S01',
  world: W4,
  bg: '#1E0F24',
  steps: [
    {id: 'debout', kind: 'action', frames: 50},
    {id: 'y1', kind: 'line', audio: 'e4s01_01_yossef', tail: 6},
    {id: 't1', kind: 'action', frames: 46},
    {id: 'r1', kind: 'rachi', audio: 'e4s01_02_rachi', side: 'right'},
    {id: 'y2', kind: 'line', audio: 'e4s01_03_yossef', tail: 6},
    {id: 't2', kind: 'action', frames: 40},
    {id: 'r2', kind: 'rachi', audio: 'e4s01_04_rachi', side: 'right'},
    {id: 'hochent', kind: 'action', frames: 36},
    {id: 'n1', kind: 'line', audio: 'e4s01_05_narrateur', tail: 40},
  ],
  camera: (m) =>
    shots(
      [
        [0, 'large'],
        [m.at('y1') - 1, 'large'],
        [m.at('y1') + 30, 'yossef'],
        [m.at('t1') - 1, 'yossef'],
        [m.at('t1'), 'menache'],
        [m.at('y2') - 1, 'menache'],
        [m.at('y2'), 'yossef'],
        [m.at('t2') - 1, 'yossef'],
        [m.at('t2'), 'menache'],
        [m.at('hochent') - 1, 'menache'],
        [m.at('hochent'), 'freres'],
        [m.at('n1') + 10, 'freres'],
        [m.end, 'large'],
      ],
      {
        large: {l: [1180, 1520, 2300], p: [1000, 1420, 1000]},
        yossef: {l: [1600, 1450, 1300], p: [1650, 1450, 800]},
        menache: {l: [1250, 1600, 1500], p: [1380, 1600, 900]},
        freres: {l: [820, 1650, 1500], p: [850, 1650, 950]},
      },
    ),
  render: (c) => {
    const {s} = c;
    const H = c.at('hochent');
    const nod = s > H && s < H + 36 ? Math.sin((s - H) * 0.35) * 6 : 0;
    const chat = (s > c.at('t1') + 2 && s < c.at('t1') + 40) || (s > c.at('t2') + 2 && s < c.at('t2') + 36);
    return (
      <Hall c={c} yossef={governor(c, ['y1', 'y2'], {lookY: 0.3})}>
        <Family c={c} list={hallTen(c, {}, (_, i) => ({head: nod * (i % 2 ? 1 : 0.8) + 4, eyeOpen: blink(s, i) * 0.85}))} />
        <Menache c={c} x={MX} y={MY} dir={-1} chat={chat} lookX={chat ? 0.6 : -0.5} />
      </Hall>
    );
  },
  overlay: (c) => (
    <>
      <Flash amount={ease(c.s, 0, 14, 1, 0)} color="#1E0F24" />
      <Tag c={c} text="Menaché, l'interprète" wx={MX - 10} wy={MY - 430} at={16} duration={80} />
    </>
  ),
  rachiExtra: {
    // la prison → la maison du père → le blé qui nourrit la famille
    r1: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <g transform={`translate(-190,0) scale(${pop(frame, 20)})`}>
          <BarsIcon x={0} y={0} s={1} />
        </g>
        <g opacity={ease(frame, 120, 140, 0, 1)}>
          <Arrow x={-95} y={0} s={0.9} />
        </g>
        <g transform={`translate(0,10) scale(${pop(frame, 140)})`}>
          <TentIcon x={0} y={0} s={0.9} />
        </g>
        <g opacity={ease(frame, 260, 280, 0, 1)}>
          <Arrow x={95} y={0} s={0.9} />
        </g>
        <g transform={`translate(190,0) scale(${pop(frame, 290)})`}>
          <ProvisionSack x={0} y={10} s={0.9} />
        </g>
      </Panel>
    ),
    // « Amen » : c'est vrai, c'est confirmé — un sceau qui confirme, et la couronne de Salomon
    r2: ({frame, width, height}) => {
      const stamp = ease(frame, 60, 80, -120, 0);
      return (
        <Panel frame={frame} width={width} height={height}>
          <g transform="translate(-60,20)">
            <rect x={-150} y={-120} width={300} height={220} rx={20} fill="#F2E2B8" stroke={C.outline} strokeWidth={STROKE} />
            {[-70, -30, 10].map((ly) => (
              <path key={ly} d={`M -110,${ly} L 110,${ly}`} stroke="#B89A6A" strokeWidth={10} strokeLinecap="round" />
            ))}
            <g transform={`translate(70,${60 + stamp})`} opacity={ease(frame, 60, 66, 0, 1)}>
              <circle r={56} fill={C.red} stroke={C.outline} strokeWidth={STROKE} />
              <path d="M -26,0 L -6,22 L 28,-22" fill="none" stroke="#FFFFFF" strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
          <g transform={`translate(190,-120) scale(${pop(frame, 230)})`}>
            <path d="M -60,30 L -70,-40 L -30,-5 L 0,-55 L 30,-5 L 70,-40 L 60,30 Z" fill={C.gold} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
            <rect x={-62} y={24} width={124} height={22} rx={6} fill={C.goldDark} stroke={C.outline} strokeWidth={STROKE * 0.8} />
          </g>
        </Panel>
      );
    },
  },
});

export const HALL_Y = HALL.yy;
