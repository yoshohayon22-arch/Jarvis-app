import React from 'react';
import {blink, ease, track} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {Courtier} from '../components/Courtier';
import {Cow} from '../components/Dream';
import {EgyptLand} from '../components/Egypt';
import {Yossef} from '../components/Yossef';
import {Panel, WORLD, shots, yossefTalk} from './common';

// SCÈNE 5 — Abondance, puis famine : le même paysage se transforme.
export const S05 = makeScene({
  id: 'S05',
  world: WORLD,
  bg: '#3F8FE0',
  steps: [
    {id: 'y1', kind: 'line', audio: 's05_01_yossef', tail: 14},
    {id: 'r1', kind: 'rachi', audio: 's05_02_rachi', side: 'right'},
    {id: 'y2', kind: 'line', audio: 's05_03_yossef', tail: 20},
    {id: 'r2', kind: 'rachi', audio: 's05_04_rachi', side: 'right'},
    {id: 'fin', kind: 'action', frames: 30},
  ],
  camera: (m) =>
    shots(
      [
        [0, 'ciel'],
        [m.cue('y1', 'abondance', 0, 0.25), 'champs'],
        [m.cue('y1', 'Puis', 0, 0.42), 'large'],
        [m.at('y2') - 1, 'large'],
        [m.at('y2') + 50, 'gens'],
        [m.end, 'large'],
      ],
      {
        ciel: {l: [1200, 900, 2200], p: [900, 1000, 1237]},
        champs: {l: [1100, 1600, 1700], p: [800, 1500, 1100]},
        large: {l: [1200, 1500, 2400], p: [820, 1400, 1237]},
        gens: {l: [1150, 1700, 1700], p: [900, 1650, 1100]},
      },
    ),
  render: (c) => {
    const {s} = c;
    const F = c.cue('y1', 'Puis', 0, 0.42);
    const ab = 1 - ease(s, F, F + 110, 0, 1);
    const Y2 = c.at('y2');
    const sad = ease(s, F + 60, F + 110, 0, 1);
    return (
      <g>
        <EgyptLand frame={s} abundance={ab} />
        {/* les habitants : joyeux, puis les mains vides */}
        {[0, 1].map((i) => (
          <Courtier key={i} uid={`h${i}`} x={800 + i * 240} y={2060 + i * 40} scale={1.15} frame={s} seed={i * 4} dir={1} hat={i ? 'cloth' : 'band'} robe={i ? '#2E7F8C' : '#C9762A'} shrug={sad * (s >= Y2 ? 1 : 0.5)} mood={sad > 0.5 ? 'worried' : 'smile'} nod={sad * 8} eyeOpen={blink(s, 12 + i)} lookX={0.4} lookY={sad * 0.6} />
        ))}
        <Yossef
          x={420}
          y={2130}
          scale={1.35}
          frame={s}
          pose={yossefTalk(c, ['y1', 'y2'], {
            mood: sad > 0.5 ? 'neutral' : 'smile',
            farArm: [track(s, [[0, -100], [F, -100], [F + 30, -70]]), -20],
            head: sad > 0.5 ? 4 : -4,
          })}
        />
      </g>
    );
  },
  rachiExtra: {
    r1: ({frame, width, height}) => {
      const eat = ease(frame, 120, 190, 0, 1);
      return (
        <Panel frame={frame} width={width} height={height}>
          <rect x={-270} y={60} width={540} height={150} rx={40} fill="#8FCB6B" opacity={0.6} />
          <Cow uid="x1" x={-130 + eat * 150} y={150} fat frame={frame} scale={1.0 * (1 - eat)} />
          <Cow uid="x2" x={140 - Math.sin(eat * Math.PI) * 50} y={150} fat={false} dir={-1} frame={frame} scale={1.0} gulp={Math.sin(eat * Math.PI)} />
        </Panel>
      );
    },
    r2: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <rect x={-270} y={60} width={540} height={150} rx={40} fill="#A69C8E" opacity={0.6} />
        <Cow uid="x3" x={0} y={160} fat={false} frame={frame} scale={1.25} />
        <g opacity={ease(frame, 150, 210, 0.9, 0)} transform="translate(120,-110)">
          <circle r={70} fill="#EAF4FF" stroke="#3A2218" strokeWidth={6} />
          <Cow uid="x4" x={0} y={40} fat frame={frame} scale={0.36} />
        </g>
      </Panel>
    ),
  },
});
