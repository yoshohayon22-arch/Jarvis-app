import React from 'react';
import {C, STROKE} from '../theme';
import {blink, ease, track} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {Cow, Stalk} from '../components/Dream';
import {Courtier} from '../components/Courtier';
import {Granary} from '../components/Egypt';
import {Pharaoh, Throne, ThroneFront} from '../components/Pharaoh';
import {ROOM} from '../components/ThroneRoom';
import {Yossef} from '../components/Yossef';
import {Flash, ROOM_SHOTS, Tag, ThroneStage, WORLD, shots} from '../scenes/common';
import {FrescoDefs} from './props';
import {FrescoPanel, FrescoWall} from './sets';

// ÉPISODE 2 — SCÈNE 0 : le rappel. Les images de l'épisode 1 défilent comme des fresques,
// puis retour dans la salle du trône, là où l'épisode 1 s'est arrêté.
const PW = 1000;
const PH = 620;
const PANELS: Array<[number, number]> = [
  [150, 330],
  [1250, 330],
  [150, 1150],
  [1250, 1150],
];
const FLOOR = ROOM.floorY + 105;

const panelShot = (i: number) => {
  const [x, y] = PANELS[i];
  return {l: [x + PW / 2, y + PH / 2, 1180] as [number, number, number], p: [x + PW / 2, y + PH / 2 + 300, 1100] as [number, number, number]};
};

export const E2S00 = makeScene({
  id: 'E2S00',
  world: WORLD,
  bg: '#D9B47A',
  steps: [
    {id: 'mur', kind: 'action', frames: 24},
    {id: 'n1', kind: 'line', audio: 'e2s00_01_narrateur', tail: 6},
    {id: 'regards', kind: 'action', frames: 110},
  ],
  camera: (m) => {
    const cut = m.cue('n1', 'trouverons', 0, 0.82);
    return shots(
      [
        [0, 'mur'],
        [m.at('n1') + 10, 'mur'],
        [m.cue('n1', 'yossef', 0, 0.06) + 6, 'p0'],
        [m.cue('n1', 'famine', 0, 0.3), 'p1'],
        [m.cue('n1', 'conseille', 0, 0.5) - 4, 'p2'],
        [m.cue('n1', 'preparer', 0, 0.68) - 4, 'p3'],
        [cut - 22, 'p3'],
        [cut - 1, 'mur2'],
        [cut, 'wide'],
        [m.at('regards'), 'wide'],
        [m.end, 'two'],
      ],
      {
        ...ROOM_SHOTS,
        mur: {l: [1200, 1100, 2400], p: [1200, 1100, 1237]},
        mur2: {l: [1200, 1100, 2300], p: [1200, 1100, 1237]},
        p0: panelShot(0),
        p1: panelShot(1),
        p2: panelShot(2),
        p3: panelShot(3),
      },
    );
  },
  sfx: [{step: 'regards', offset: 10, file: 'sfx_foule', volume: 0.35, frames: 120}],
  render: (c) => {
    const {s} = c;
    const cut = c.cue('n1', 'trouverons', 0, 0.82);
    if (s < cut) {
      return (
        <g>
          <FrescoDefs />
          <FrescoWall w={2400} h={2200} />
          {/* 1. les vaches grasses et maigres */}
          <FrescoPanel x={PANELS[0][0]} y={PANELS[0][1]} w={PW} h={PH} uid="f0">
            <rect width={PW} height={PH} fill="#BFE3F0" />
            <rect y={330} width={PW} height={130} fill="#5FB0E0" />
            <rect y={440} width={PW} height={200} fill="#8FCB6B" />
            <Cow x={280} y={560} uid="fc1" frame={s} fat scale={0.9} />
            <Cow x={720} y={560} uid="fc2" frame={s} fat={false} scale={0.9} dir={-1} />
          </FrescoPanel>
          {/* 2. les épis pleins et desséchés */}
          <FrescoPanel x={PANELS[1][0]} y={PANELS[1][1]} w={PW} h={PH} uid="f1">
            <rect width={PW} height={PH} fill="#F6E2B0" />
            <rect y={520} width={PW} height={120} fill="#C99A55" />
            {[0, 1, 2].map((i) => (
              <Stalk key={i} x={140 + i * 110} y={560} frame={s} dry={false} scale={0.8} seed={i} />
            ))}
            {[0, 1, 2].map((i) => (
              <Stalk key={`d${i}`} x={640 + i * 110} y={560} frame={s} dry scale={0.8} seed={i + 5} />
            ))}
          </FrescoPanel>
          {/* 3. Yossef devant le trône */}
          <FrescoPanel x={PANELS[2][0]} y={PANELS[2][1]} w={PW} h={PH} uid="f2">
            <rect width={PW} height={PH} fill="#E3B36A" />
            <rect y={520} width={PW} height={120} fill="#B9793A" />
            <g transform="translate(700,330) scale(0.5)">
              <Throne x={0} y={0} />
              <Pharaoh x={0} y={0} frame={s} pose={{mood: 'smile', lookX: -0.8, arm: [40, 90]}} />
              <ThroneFront x={0} y={0} />
            </g>
            <Yossef x={300} y={590} scale={0.62} frame={s} pose={{nearArm: [-40, -70], mood: 'smile', lookX: 0.8}} />
          </FrescoPanel>
          {/* 4. la carte et les greniers */}
          <FrescoPanel x={PANELS[3][0]} y={PANELS[3][1]} w={PW} h={PH} uid="f3">
            <rect width={PW} height={PH} fill="#F6E4B4" />
            <path d="M 500,0 Q 600,160 460,320 T 520,640" fill="none" stroke={C.outline} strokeWidth={46} strokeLinecap="round" />
            <path d="M 500,0 Q 600,160 460,320 T 520,640" fill="none" stroke="#3FA8E6" strokeWidth={34} strokeLinecap="round" />
            {[[300, 200], [720, 260], [320, 470], [700, 560]].map(([gx, gy], i) => (
              <Granary key={i} x={gx} y={gy} scale={0.6} full />
            ))}
          </FrescoPanel>
        </g>
      );
    }
    const R = c.at('regards');
    const turn = ease(s, cut + 6, cut + 26, 0, 1);
    return (
      <ThroneStage
        c={c}
        yx={1000}
        light={ease(s, cut + 10, R + 40, 0.3, 0.75)}
        yossef={{head: 4, mood: 'smile', eyeOpen: blink(s, 1), lookX: 0.7, lookY: 0.2, nearArm: [4, 6], farArm: [-6, -8]}}
        pharaoh={{lean: 8, head: 2, arm: [track(s, [[cut, 40], [cut + 20, 80]]), 18], point: s > cut + 20, mood: 'smile', brows: 0.9, eyeOpen: blink(s, 7, 90), lookX: -0.9, lookY: 0.4}}
        mid={[0, 1, 2, 3].map((i) => (
          <Courtier
            key={i}
            uid={`rv${i}`}
            x={300 + i * 160}
            y={FLOOR + (i % 2 ? 26 : 0)}
            frame={s}
            seed={i * 5}
            hat={(['band', 'cloth', 'cone', 'band'] as const)[i]}
            robe={['#2E7F8C', '#A0452E', '#7A4FA0', '#C9762A'][i]}
            beard={i === 2}
            mood="smile"
            eyeOpen={blink(s, 20 + i)}
            lookX={0.5 + turn * 0.4}
            nod={turn * 6}
          />
        ))}
      />
    );
  },
  overlay: (c) => {
    const cut = c.cue('n1', 'trouverons', 0, 0.82);
    return (
      <>
        <Flash amount={ease(c.s, cut - 6, cut, 0, 1) * ease(c.s, cut, cut + 10, 1, 0)} />
        <Tag c={c} text="Yossef" wx={1006} wy={FLOOR - 560} at={c.at('regards') + 6} duration={76} />
        <Tag c={c} text="Pharaon" wx={1830} wy={880} at={c.at('regards') + 30} duration={76} />
        <Flash amount={ease(c.s, 0, 14, 1, 0)} color="#000000" />
      </>
    );
  },
});
