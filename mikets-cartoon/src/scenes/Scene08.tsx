import React from 'react';
import {C, STROKE} from '../theme';
import {blink, ease, track} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {Courtier} from '../components/Courtier';
import {ROOM} from '../components/ThroneRoom';
import {Panel, ROOM_SHOTS, Tag, ThroneStage, WORLD, pharaohIdle, pop, shots} from './common';

// SCÈNE 8 — « Y a-t-il un homme comme lui ? » Tous les regards se tournent vers Yossef.
const FLOOR = ROOM.floorY + 105;

export const S08 = makeScene({
  id: 'S08',
  world: WORLD,
  steps: [
    {id: 'n1', kind: 'line', audio: 's08_01_narrateur', tail: 10},
    {id: 'p1', kind: 'line', audio: 's08_02_pharaon', tail: 16},
    {id: 'r1', kind: 'rachi', audio: 's08_03_rachi'},
    {id: 'regards', kind: 'action', frames: 120},
  ],
  camera: (m) =>
    shots(
      [
        [0, 'wide'],
        [m.at('p1') - 6, 'wide'],
        [m.at('p1') + 16, 'pharaoh'],
        [m.at('regards'), 'pharaoh'],
        [m.at('regards') + 30, 'wide'],
        [m.at('regards') + 60, 'wide'],
        [m.end, 'final'],
      ],
      {...ROOM_SHOTS, final: {l: [1080, 1450, 1300], p: [1080, 1380, 800]}},
    ),
  sfx: [{step: 'regards', offset: 50, file: 'sfx_lumiere', volume: 0.55}],
  render: (c) => {
    const {s} = c;
    const P = c.at('p1');
    const R = c.at('regards');
    const search = s >= R && s < R + 50;
    const turn = ease(s, R + 46, R + 62, 0, 1);
    return (
      <ThroneStage
        c={c}
        yx={1080}
        light={ease(s, R + 54, R + 110, 0, 1)}
        yossef={{head: track(s, [[0, 4], [R + 60, 4], [R + 90, 10]]), mood: 'smile', eyeOpen: blink(s, 1), lookX: 0.7, lookY: 0.2, nearArm: [-16, -120], farArm: [-6, -8]}}
        pharaoh={pharaohIdle(c, ['p1'], {
          mood: 'smile',
          brows: 0.9,
          lean: track(s, [[0, 2], [P, 2], [P + 20, 9]]),
          arm: s >= P ? [track(s, [[P, 14], [P + 16, 80]]), 18] : [14, 62],
          point: s > P + 80,
          lookX: search ? Math.sin((s - R) * 0.2) : -0.9,
          lookY: 0.4,
        })}
        mid={[0, 1, 2, 3].map((i) => (
          <Courtier
            key={i}
            uid={`sv${i}`}
            x={380 + i * 165}
            y={FLOOR + (i % 2 ? 26 : 0)}
            frame={s}
            seed={i * 5}
            hat={(['band', 'cloth', 'none', 'band'] as const)[i]}
            robe={['#2E7F8C', '#A0452E', '#7A4FA0', '#C9762A'][i]}
            mood="smile"
            nod={s < P ? Math.sin(s * 0.3 + i) * 7 : 0}
            eyeOpen={blink(s, 20 + i)}
            dir={search && Math.sin((s - R) * 0.22 + i * 1.7) < 0 ? -1 : 1}
            lookX={0.5 + turn * 0.4}
            arm={turn > 0.5 && i % 2 === 0 ? [-70, -10] : undefined}
          />
        ))}
      />
    );
  },
  overlay: (c) => <Tag c={c} text="Les serviteurs" wx={630} wy={FLOOR - 520} at={12} duration={70} />,
  rachiExtra: {
    // La petite lettre du début sert de point d'interrogation : on cherche partout… un seul comme lui ?
    r1: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <g transform={`translate(${Math.sin(frame * 0.06) * 150},${-20 + Math.cos(frame * 0.09) * 50})`}>
          <circle r={74} fill="#DDF3FF" stroke={C.outline} strokeWidth={STROKE * 1.6} />
          <path d="M 52,52 L 120,120" stroke={C.outline} strokeWidth={30} strokeLinecap="round" />
          <path d="M 52,52 L 120,120" stroke={C.goldDark} strokeWidth={18} strokeLinecap="round" />
        </g>
        <g transform={`translate(190,-130) scale(${pop(frame, 200) * (1 + 0.08 * Math.sin(frame * 0.3))})`}>
          <circle r={56} fill={C.red} stroke={C.outline} strokeWidth={STROKE * 1.3} />
          <path d="M -16,-14 Q -16,-34 2,-34 Q 20,-34 20,-16 Q 20,-2 2,4 L 2,14" fill="none" stroke="#FFFFFF" strokeWidth={11} strokeLinecap="round" />
          <circle cx={2} cy={30} r={7} fill="#FFFFFF" />
        </g>
      </Panel>
    ),
  },
});
