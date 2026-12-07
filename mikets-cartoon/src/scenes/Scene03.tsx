import React from 'react';
import {blink, ease} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {Courtier} from '../components/Courtier';
import {DREAM, DreamVignette, DreamWorld, Stalk} from '../components/Dream';
import {ROOM} from '../components/ThroneRoom';
import {Flash, ROOM_SHOTS, ThroneStage, WORLD, peak, pharaohIdle, shots} from './common';

// SCÈNE 3 — Le rêve des épis, puis les magiciens qui ne savent pas.
const FLOOR = ROOM.floorY + 105;
const GY = DREAM.shoreY + 420;

export const S03 = makeScene({
  id: 'S03',
  world: WORLD,
  steps: [
    {id: 'p1', kind: 'line', audio: 's03_01_pharaon', tail: 16},
    {id: 'r1', kind: 'rachi', audio: 's03_02_rachi'},
    {id: 'p2', kind: 'line', audio: 's03_03_pharaon', tail: 40},
  ],
  camera: (m) => {
    const AP = m.cue('p1', 'Après');
    const P2 = m.at('p2');
    const BK = m.cue('p2', 'Je', 0, 0.48) - 6;
    return shots(
      [
        [0, 'or'],
        [AP - 10, 'orHaut'],
        [AP + 30, 'deux'],
        [P2 - 1, 'sec'],
        [P2 + 30, 'deux'],
        [BK - 1, 'deux'],
        [BK, 'pharaoh'],
        [BK + 40, 'pharaoh'],
        [m.cue('p2', 'personne', 0, 0.8), 'left'],
        [m.end, 'wide'],
      ],
      {
        ...ROOM_SHOTS,
        or: {l: [900, 1750, 1500], p: [900, 1600, 1000]},
        orHaut: {l: [900, 1500, 1300], p: [900, 1500, 900]},
        deux: {l: [1200, 1560, 1900], p: [1200, 1560, 1237]},
        sec: {l: [1500, 1500, 1300], p: [1500, 1500, 900]},
      },
    );
  },
  render: (c) => {
    const {s} = c;
    const AP = c.cue('p1', 'Après');
    const P2 = c.at('p2');
    const BK = c.cue('p2', 'Je', 0, 0.48) - 6;
    const NO = c.cue('p2', 'personne', 0, 0.8);
    if (s >= BK) {
      const shrug = ease(s, NO, NO + 16, 0, 1);
      return (
        <ThroneStage
          c={c}
          yossef={{head: -2, eyeOpen: blink(s, 1), lookX: 0.8, lookY: -0.3}}
          yx={1180}
          pharaoh={pharaohIdle(c, ['p2'], {brows: 0, lean: 8, arm: s > NO ? [70, 20] : [32, 104], lookX: s > NO ? -1 : -0.8})}
          mid={[0, 1, 2].map((i) => (
            <Courtier key={i} uid={`m${i}`} x={330 + i * 230} y={FLOOR + (i === 1 ? 24 : 0)} frame={s} seed={i * 3} hat="cone" beard={i !== 1} robe={['#7A4FA0', '#2E7F8C', '#A0452E'][i]} shrug={shrug} nod={shrug * (i - 1) * 8} mood="worried" eyeOpen={blink(s, 11 + i)} lookX={0.6} />
          ))}
        />
      );
    }
    const wind = ease(s, AP - 4, AP + 24, 0, 1);
    const eat = ease(s, P2 + 20, P2 + 62, 0, 1);
    return (
      <g>
        <DreamWorld frame={s} field wind={wind * (1 - eat * 0.6)} />
        <Stalk x={880 + eat * 330} y={GY} frame={s} dry={false} grow={ease(s, 6, 70, 0, 1) * (1 - eat)} scale={1.05} seed={1} />
        <Stalk x={1520 - Math.sin(eat * Math.PI) * 120} y={GY} frame={s} dry grow={ease(s, AP + 6, AP + 60, 0, 1)} scale={1.05} seed={5} gulp={Math.sin(eat * Math.PI)} />
      </g>
    );
  },
  overlay: (c) => {
    const BK = c.cue('p2', 'Je', 0, 0.48) - 6;
    return (
      <>
        <DreamVignette amount={c.s < BK ? 1 : 0} />
        <Flash amount={Math.max(peak(c.s, BK, 9), ease(c.s, 0, 12, 1, 0))} />
      </>
    );
  },
});
