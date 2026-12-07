import React from 'react';
import {blink, ease} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {DivineLight} from '../components/DivineLight';
import {EgyptLand, LAND} from '../components/Egypt';
import {RachiBust} from '../components/RachiMedallion';
import {Yossef} from '../components/Yossef';
import {Flash, WORLD, shots, voice} from './common';

// SCÈNE 9 — Ce qu'on retient : Rachi sort de son médaillon ; Yossef face à l'Égypte.
export const S09 = makeScene({
  id: 'S09',
  world: WORLD,
  bg: '#5B3A8A',
  steps: [
    {id: 'r1', kind: 'line', audio: 's09_01_rachi', tail: 10},
    {id: 'r2', kind: 'line', audio: 's09_02_rachi', tail: 14},
    {id: 'r3', kind: 'line', audio: 's09_03_rachi', tail: 20},
    {id: 'n1', kind: 'line', audio: 's09_04_narrateur', tail: 90},
  ],
  camera: (m) =>
    shots(
      [
        [0, 'rachi'],
        [m.at('r2'), 'rachi'],
        [m.at('r2') + 50, 'lumiere'],
        [m.at('r3') - 1, 'lumiere'],
        [m.at('r3') + 40, 'greniers'],
        [m.at('n1') - 1, 'greniers'],
        [m.at('n1') + 50, 'yossef'],
        [m.end, 'final'],
      ],
      {
        rachi: {l: [1200, 1550, 2100], p: [1000, 1300, 1237]},
        lumiere: {l: [1250, 1500, 2300], p: [1150, 1250, 1237]},
        greniers: {l: [1200, 1600, 2000], p: [900, 1500, 1237]},
        yossef: {l: [1000, 1550, 1700], p: [700, 1500, 1100]},
        final: {l: [1200, 1400, 2400], p: [900, 1300, 1237]},
      },
    ),
  sfx: [{step: 'r2', offset: 150, file: 'sfx_lumiere', volume: 0.5}],
  render: (c) => {
    const {s} = c;
    const R2 = c.at('r2');
    const R3 = c.at('r3');
    const N = c.at('n1');
    const v = voice(c, ['r1', 'r2', 'r3']);
    const leave = ease(s, N - 4, N + 30, 0, 1);
    const rx = c.portrait ? 1000 : 700;
    return (
      <g>
        <EgyptLand frame={s} abundance={1} sunset={1} granaries={ease(s, R3 + 30, R3 + 200, 0, 1)} />
        <g opacity={ease(s, R3 + 20, R3 + 90, 1, 0)}>
          <DivineLight x={1500} floorY={LAND.horizon + 300} amount={ease(s, R2 + 120, R2 + 220, 0, 0.9)} frame={c.frame} layer="back" />
        </g>
        <g opacity={ease(s, N + 10, N + 50, 0, 1)}>
          <Yossef x={560} y={2160} scale={1.5} frame={s} pose={{head: -6, mood: 'smile', eyeOpen: blink(s, 1), lookX: 0.9, lookY: -0.3, nearArm: [4, 6], farArm: [-6, -8]}} />
        </g>
        {/* Rachi, cette fois hors du médaillon */}
        {leave < 1 ? (
          <g transform={`translate(${rx},${1800 + leave * 900 + ease(s, 0, 24, 500, 0)}) scale(1.75)`}>
            <RachiBust frame={c.frame} open={v.m} speaking={v.on} lookX={0.3} wink={s > R3 + 60 && s < R3 + 74} />
          </g>
        ) : null}
      </g>
    );
  },
  overlay: (c) => (
    <>
      <Flash amount={ease(c.s, 0, 14, 1, 0)} color="#1E0F24" />
      <Flash amount={ease(c.s, c.end - 50, c.end - 4, 0, 1)} color="#000000" />
    </>
  ),
});
