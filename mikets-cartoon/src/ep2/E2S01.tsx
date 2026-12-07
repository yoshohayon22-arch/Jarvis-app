import React from 'react';
import {C, STROKE} from '../theme';
import {blink, clamp, ease, track} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {Courtier} from '../components/Courtier';
import {ROOM} from '../components/ThroneRoom';
import {Panel, ROOM_SHOTS, WORLD, pop, shots, voice, yossefTalk} from '../scenes/common';
import {Palace, ProvisionSack, pharaohPath} from './common';

// ÉPISODE 2 — SCÈNE 1 : « Personne n'est sage comme toi » (v. 39-40).
// Pharaon descend de son trône vers Yossef, puis y remonte ; Yossef se place juste à côté, une marche plus bas.
const FLOOR = ROOM.floorY + 105;

const SmallThrone: React.FC<{x: number; y: number; s: number; crown?: boolean}> = ({x, y, s, crown}) => (
  <g transform={`translate(${x},${y}) scale(${s})`}>
    <path d="M -80,60 L -80,-140 Q -80,-210 0,-210 Q 80,-210 80,-140 L 80,60 Z" fill={C.gold} stroke={C.outline} strokeWidth={STROKE} />
    <path d="M -56,40 L -56,-130 Q -56,-180 0,-180 Q 56,-180 56,-130 L 56,40 Z" fill={C.lapis} stroke={C.outline} strokeWidth={STROKE * 0.8} />
    <rect x={-96} y={20} width={192} height={44} rx={16} fill={C.red} stroke={C.outline} strokeWidth={STROKE} />
    <rect x={-90} y={60} width={180} height={70} rx={10} fill={C.goldDark} stroke={C.outline} strokeWidth={STROKE} />
    {crown ? <path d="M -50,-230 L -50,-290 L -24,-262 L 0,-300 L 24,-262 L 50,-290 L 50,-230 Z" fill={C.goldLight} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" /> : null}
  </g>
);

export const E2S01 = makeScene({
  id: 'E2S01',
  world: WORLD,
  steps: [
    {id: 'leve', kind: 'action', frames: 40},
    {id: 'marche', kind: 'action', frames: 96},
    {id: 'p1', kind: 'line', audio: 'e2s01_01_pharaon', tail: 16},
    {id: 'r1', kind: 'rachi', audio: 'e2s01_02_rachi', label: 'Rachi'},
    {id: 'p2', kind: 'line', audio: 'e2s01_03_pharaon', tail: 16},
    {id: 'r2', kind: 'rachi', audio: 'e2s01_04_rachi', side: 'right'},
    {id: 'r3', kind: 'rachi', audio: 'e2s01_05_rachi', side: 'right'},
    {id: 'retour', kind: 'action', frames: 150},
  ],
  camera: (m) =>
    shots(
      [
        [0, 'pharaoh'],
        [m.at('leve') + 25, 'pharaoh'],
        [m.at('leve') + 26, 'wide'],
        [m.at('p1'), 'wide'],
        [m.at('p1') + 24, 'face'],
        [m.at('p2') - 1, 'face'],
        [m.at('p2'), 'ph2'],
        [m.at('retour'), 'ph2'],
        [m.at('retour') + 50, 'wide'],
        [m.at('retour') + 85, 'wide'],
        [m.at('retour') + 86, 'final'],
        [m.end, 'final'],
      ],
      {
        ...ROOM_SHOTS,
        face: {l: [1100, 1450, 1250], p: [1000, 1400, 760]},
        ph2: {l: [1250, 1350, 1300], p: [1260, 1300, 800]},
        final: {l: [1750, 1250, 1350], p: [1720, 1250, 860]},
      },
    ),
  sfx: [{step: 'p1', offset: 10, file: 'sfx_lumiere', volume: 0.4}],
  render: (c) => {
    const {s} = c;
    const L = c.at('leve');
    const M = c.at('marche');
    const B = c.at('retour');
    const v = voice(c, ['p1', 'p2']);
    // Pharaon : se lève, descend, parle, puis remonte et se rassoit.
    const down = ease(s, M, M + 90, 0, 1, (t) => t);
    const back = ease(s, B, B + 80, 0, 1, (t) => t);
    const t = down * (1 - back);
    const p = pharaohPath(t);
    const walking = (s > M && s < M + 90) || (s > B && s < B + 80);
    const seated = s < L + 26 || s > B + 86;
    const standing = seated ? 0 : 1;
    const flip = s > B && s < B + 84;
    // Yossef monte se placer à côté du trône, une marche plus bas.
    const climb = ease(s, B + 50, B + 130, 0, 1, (q) => q);
    const yx = track(climb, [[0, 900], [0.6, 1380], [1, 1520]], (q) => q);
    const yy = track(climb, [[0, FLOOR], [0.6, 1720], [1, 1624]], (q) => q);
    const yWalk = climb > 0 && climb < 1;
    return (
      <Palace
        c={c}
        yx={yx}
        yy={yy}
        light={ease(s, c.at('p1') + 6, c.at('p1') + 60, 0, 0.75) * ease(s, B + 40, B + 80, 1, 0.25)}
        yossef={{
          ...yossefTalk(c, [], {mood: 'smile', head: 2, lookX: 0.8, lookY: s > c.at('p1') ? -0.1 : 0.2}),
          walk: yWalk ? 1 : 0,
          walkPhase: climb * 26,
          royal: false,
        }}
        place={seated ? null : {x: p.x, feet: p.feet, flip, scale: p.scale}}
        pharaoh={{
          standing,
          walk: walking ? 1 : 0,
          walkPhase: s * 0.22,
          lean: seated ? 3 : 2 + v.m * 2,
          head: 2 + v.m * 2.5,
          arm: v.on ? [44 + v.g * 10, 70 + v.g * 20] : s > c.at('p2') + 30 && s < B ? [70, 20] : [14, 62],
          point: v.on && s > c.at('p2') + 40,
          mouth: v.m,
          mood: 'smile',
          brows: 0.8,
          eyeOpen: blink(s, 7, 90),
          lookX: -0.85,
          lookY: 0.3,
        }}
        mid={[0, 1, 2].map((i) => (
          <Courtier key={i} uid={`c1${i}`} x={240 + i * 170} y={FLOOR + (i % 2 ? 24 : 0)} frame={s} seed={i * 3} hat={(['band', 'cone', 'cloth'] as const)[i]} beard={i === 1} robe={['#2E7F8C', '#7A4FA0', '#A0452E'][i]} mood="smile" eyeOpen={blink(s, 30 + i)} lookX={0.9} nod={clamp((s - c.at('p1')) / 40) * 5} />
        ))}
      />
    );
  },
  rachiExtra: {
    // Tous les besoins du peuple passeront par Yossef : l'intendant et les provisions.
    r2: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <g transform={`translate(-150,10) rotate(${Math.sin(frame * 0.08) * 8})`}>
          <circle r={56} fill="none" stroke={C.outline} strokeWidth={22} />
          <circle r={56} fill="none" stroke={C.gold} strokeWidth={12} />
          <path d="M 40,40 L 120,120 M 96,96 l 22,-22 M 112,112 l 22,-22" stroke={C.outline} strokeWidth={24} strokeLinecap="round" />
          <path d="M 40,40 L 120,120 M 96,96 l 22,-22 M 112,112 l 22,-22" stroke={C.goldDark} strokeWidth={13} strokeLinecap="round" />
        </g>
        {[[60, 80, 0], [160, 80, 1], [110, -20, 2], [210, -20, 3]].map(([x, y, i]) => (
          <g key={i} transform={`translate(${x},${y}) scale(${pop(frame, 30 + i * 16)}) translate(${-x},${-y})`}>
            <ProvisionSack x={x} y={y} s={0.9} />
          </g>
        ))}
      </Panel>
    ),
    // Le trône = la dignité royale : un trône plus grand que l'autre.
    r3: ({frame, width, height}) => {
      const grow = ease(frame, 200, 260, 1, 1.35);
      return (
        <Panel frame={frame} width={width} height={height}>
          <SmallThrone x={-120} y={60} s={0.9} />
          <SmallThrone x={130} y={60} s={0.9 * grow} crown={frame > 60} />
          <path d={`M -10,${-110 - (grow - 1) * 200} l 40,-50 l 40,50`} fill="none" stroke={C.red} strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" opacity={grow > 1.02 ? 1 : 0} />
        </Panel>
      );
    },
  },
});
