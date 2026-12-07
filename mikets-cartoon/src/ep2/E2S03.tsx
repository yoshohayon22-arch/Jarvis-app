import React from 'react';
import {C, STROKE} from '../theme';
import {blink, clamp, ease, track} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {Panel, Tag, pop, voice} from '../scenes/common';
import {Dots, follow, joinCams, viceroy} from './common';
import {Chariot} from './props';
import {AVENUE, CH_SCALE, Procession, ROAD_Y, crowdKneel} from './procession';

// ÉPISODE 2 — SCÈNE 3 : le deuxième char et « Avrekh ! » (v. 43).
const SPEED = 4.2;
const START = -300;
const GAP = 1380;

const phX = (s: number) => START + SPEED * s;
const yoX = (s: number) => phX(s) - GAP;

export const E2S03 = makeScene({
  id: 'E2S03',
  world: AVENUE,
  bg: '#3F8FE0',
  steps: [
    {id: 'foule', kind: 'action', frames: 120},
    {id: 'n1', kind: 'line', audio: 'e2s03_01_narrateur', tail: 30},
    {id: 'r1', kind: 'rachi', audio: 'e2s03_02_rachi', side: 'right'},
    {id: 'fanfare', kind: 'action', frames: 70},
    {id: 'h1', kind: 'line', audio: 'e2s03_03_herauts', tail: 10},
    {id: 'genoux', kind: 'action', frames: 110},
    {id: 'r2', kind: 'rachi', audio: 'e2s03_04_rachi', side: 'right'},
    {id: 's1', kind: 'rachi', audio: 'e2s03_05_yehouda', side: 'right', cast: 'sage0', label: 'Rabbi Yehouda'},
    {id: 's2', kind: 'rachi', audio: 'e2s03_06_yosse', side: 'right', cast: 'sage1', label: 'Rabbi Yossé ben Dourmaskit'},
    {id: 'n2', kind: 'line', audio: 'e2s03_07_narrateur', tail: 60},
  ],
  camera: (m) => {
    const N = m.at('n1');
    const F = m.at('fanfare');
    return joinCams(
      // la foule et le char de Pharaon
      follow(0, N - 1, (s) => ({l: [Math.max(1100, phX(s) + 200), 1450, 2300], p: [Math.max(700, phX(s) + 250), 1450, 1237]})),
      // le deuxième char : Yossef
      follow(N, F + 60, (s) => ({l: [yoX(s) + 240, 1420, track(s, [[N, 2200], [N + 60, 1500]])], p: [yoX(s) + 140, 1380, 1000]})),
      // les hérauts crient, la foule s'agenouille
      follow(F + 61, m.at('n2') - 1, (s) => ({l: [yoX(s) + 500, 1430, 2000], p: [yoX(s) + 300, 1420, 1237]})),
      follow(m.at('n2'), m.end, (s) => ({l: [yoX(s) + 600, 1350, track(s, [[m.at('n2'), 2000], [m.end, 2600]])], p: [yoX(s) + 300, 1300, 1237]})),
    );
  },
  sfx: [
    {step: 'foule', offset: 0, file: 'sfx_ovation', volume: 0.35, frames: 140},
    {step: 'fanfare', offset: 6, file: 'sfx_trompettes', volume: 0.6, frames: 110},
    {step: 'genoux', offset: 0, file: 'sfx_foule', volume: 0.3, frames: 120},
  ],
  render: (c) => {
    const {s} = c;
    const F = c.at('fanfare');
    const K = c.at('genoux');
    const yx = yoX(s);
    const blow = ease(s, F, F + 12, 0, 1) * ease(s, F + 60, F + 72, 1, 0);
    const shout = voice(c, ['h1']);
    return (
      <Procession
        c={c}
        phX={phX(s)}
        yoX={yx}
        speed={1}
        dist={SPEED * s}
        pharaoh={{lean: 0, head: 0, arm: [40, 60], mood: 'smile', brows: 0.6, eyeOpen: blink(s, 7, 90), lookX: -0.6, lookY: 0}}
        yossef={viceroy(c, [], {head: -4, nearArm: s > c.at('n2') ? [-120, -20] : [4, 6], lookX: 0.7, lookY: -0.1})}
        heralds={{x: yx + 860, blow: Math.max(blow, shout.on ? 0.05 : 0), walk: 1}}
        kneel={(x) => crowdKneel(yx + 300, x, ease(s, K - 30, K, 0, 1))}
        cheer={s < K ? 1 : 0}
      />
    );
  },
  overlay: (c) => {
    const yx = yoX(c.s);
    const N = c.at('n1');
    const H = c.at('h1');
    const herald = c.toScreen(yx + 980, ROAD_Y - 330);
    const shout = voice(c, ['h1']);
    return (
      <>
        <Tag c={c} text="Pharaon" wx={phX(c.s) + 10} wy={ROAD_Y - 640} at={40} duration={70} />
        <Tag c={c} text="Yossef" wx={yx + 30} wy={ROAD_Y - 560} at={N + 30} duration={70} />
        <Tag c={c} text="Les hérauts" wx={yx + 940} wy={ROAD_Y - 400} at={c.at('fanfare') + 6} duration={60} />
        {/* « Avrekh ! » : on montre le cri, sans écrire le mot */}
        {shout.on
          ? [0, 1, 2].map((i) => {
              const k = ((c.s - H) * 0.06 + i / 3) % 1;
              const r = (80 + k * 220) * (c.width / 1920);
              return <div key={i} style={{position: 'absolute', left: herald.x - r, top: herald.y - r, width: r * 2, height: r * 2, borderRadius: '50%', border: `${8 * (1 - k)}px solid rgba(255,226,122,${0.8 * (1 - k)})`}} />;
            })
          : null}
      </>
    );
  },
  rachiExtra: {
    // Le deuxième char : celui qui roule juste après celui du roi.
    r1: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <g transform="translate(-20,150) scale(0.42)">
          <Chariot x={170} y={0} frame={frame} speed={0.6} dist={frame * 3} royal uid="pa1" />
          <Chariot x={-560} y={0} frame={frame} speed={0.6} dist={frame * 3 + 200} uid="pa2" />
        </g>
        <g transform={`translate(110,-140) scale(${pop(frame, 30)})`}>
          <Dots x={0} y={0} n={1} />
        </g>
        <g transform={`translate(-200,-140) scale(${pop(frame, 70)})`}>
          <Dots x={0} y={0} n={2} />
        </g>
      </Panel>
    ),
    // Avrekh : « le père du roi », son conseiller (rékh = roi, comme rex).
    r2: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <g transform={`translate(-120,40) scale(${pop(frame, 10)})`}>
          <path d="M -100,40 L -100,-60 L -50,-10 L 0,-90 L 50,-10 L 100,-60 L 100,40 Z" fill={C.gold} stroke={C.outline} strokeWidth={STROKE * 1.4} strokeLinejoin="round" />
          {[-60, 0, 60].map((x) => (
            <circle key={x} cx={x} cy={10} r={14} fill={x ? C.turquoise : C.red} stroke={C.outline} strokeWidth={STROKE * 0.7} />
          ))}
        </g>
        <g transform={`translate(150,40) scale(${pop(frame, 120)})`}>
          <rect x={-70} y={-110} width={140} height={190} rx={14} fill="#F6E4B4" stroke={C.outline} strokeWidth={STROKE} />
          {[-70, -40, -10, 20, 50].map((y) => (
            <path key={y} d={`M -44,${y} L 44,${y}`} stroke="#B9793A" strokeWidth={8} strokeLinecap="round" />
          ))}
          <circle cx={60} cy={-120} r={36} fill={C.goldLight} stroke={C.outline} strokeWidth={STROKE} />
          <path d="M 48,-128 Q 60,-150 72,-128 M 60,-108 L 60,-100" fill="none" stroke={C.outline} strokeWidth={6} strokeLinecap="round" />
        </g>
      </Panel>
    ),
    // Birkayim, les genoux : tout le monde s'agenouillait.
    s2: ({frame, width, height}) => {
      const k = clamp((frame - 90) / 30);
      return (
        <Panel frame={frame} width={width} height={height}>
          {[-150, 0, 150].map((x, i) => (
            <g key={x} transform={`translate(${x},${90 + k * 40}) rotate(${k * 30 * (1 - i * 0)} 0 -40)`}>
              <circle cy={-150} r={36} fill="#D69A68" stroke={C.outline} strokeWidth={STROKE} />
              <path d="M -40,-110 L 40,-110 L 50,40 L -50,40 Z" fill={[C.red, C.turquoise, C.gold][i]} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
            </g>
          ))}
          <ellipse cx={0} cy={140} rx={260} ry={24} fill="#3A2218" opacity={0.15} />
        </Panel>
      );
    },
  },
});
