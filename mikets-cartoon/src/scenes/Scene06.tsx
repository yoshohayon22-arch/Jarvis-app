import React from 'react';
import {C, STROKE} from '../theme';
import {ease, track} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {Hourglass} from '../components/Egypt';
import {Panel, ROOM_SHOTS, ThroneStage, WORLD, pharaohIdle, pop, shots, yossefTalk} from './common';

// SCÈNE 6 — Pourquoi deux fois ? La chose est décidée, et elle arrive bientôt : le sablier se retourne.
export const S06 = makeScene({
  id: 'S06',
  world: WORLD,
  steps: [
    {id: 'q', kind: 'action', frames: 34},
    {id: 'y1', kind: 'line', audio: 's06_01_yossef', tail: 20},
    {id: 'r1', kind: 'rachi', audio: 's06_02_rachi'},
    {id: 'fin', kind: 'action', frames: 40},
  ],
  camera: (m) =>
    shots(
      [
        [0, 'pharaoh'],
        [m.at('y1') - 4, 'pharaoh'],
        [m.at('y1') + 20, 'two'],
        [m.cue('y1', 'décidée') - 6, 'two'],
        [m.cue('y1', 'décidée') + 20, 'sablier'],
        [m.end - 30, 'sablier'],
        [m.end, 'two'],
      ],
      {...ROOM_SHOTS, sablier: {l: [1280, 1230, 1600], p: [1200, 1200, 1000]}},
    ),
  sfx: [{step: 'y1', offset: 80, file: 'sfx_lumiere', volume: 0.45}],
  render: (c) => {
    const {s} = c;
    const Y = c.at('y1');
    const D = c.cue('y1', 'décidée');
    const H = c.cue('y1', 'Hachem', 0);
    const SOON = c.cue('y1', 'bientôt');
    const flip = ease(s, SOON, SOON + 22, 0, 180);
    const sand = s < SOON ? 0 : ease(s, SOON + 22, SOON + 260, 0.02, 0.9);
    return (
      <ThroneStage
        c={c}
        light={track(s, [[H - 4, 0], [H + 40, 0.8], [c.end, 0.6]])}
        yossef={yossefTalk(c, ['y1'], {farArm: s > D ? [-130, -24] : undefined, lookY: s > H ? -0.7 : -0.3, head: s > H ? -10 : undefined})}
        pharaoh={pharaohIdle(c, [], {
          // « Pourquoi deux fois ? » : il lève la main, deux doigts
          arm: s < Y + 30 ? [track(s, [[0, 14], [14, 96]]), track(s, [[0, 62], [14, 60]]) + Math.sin(s * 0.5) * 6] : [14, 62],
          point: s > 10 && s < Y + 30,
          brows: s < D ? 0.1 : 1,
          lean: 9,
          lookY: s > D ? -0.2 : 0.4,
        })}
      >
        <g transform={`translate(1290,${1070 + Math.sin(s * 0.05) * 8})`}>
          <circle r={250 * pop(s, D)} fill={C.lightCore} opacity={0.35} />
          <Hourglass x={0} y={0} scale={0.82 * pop(s, D)} sand={sand} flip={flip} frame={s} />
        </g>
      </ThroneStage>
    );
  },
  rachiExtra: {
    // Le rêve double, comme une alarme : ça arrive maintenant !
    r1: ({frame, width, height}) => {
      const ring = frame > 120 ? Math.sin(frame * 0.9) * 16 : Math.sin(frame * 0.12) * 3;
      return (
        <Panel frame={frame} width={width} height={height}>
          <g transform={`translate(0,-10) rotate(${ring} 0 -150)`}>
            <path d="M -120,90 Q -110,-130 0,-140 Q 110,-130 120,90 Z" fill={C.gold} stroke={C.outline} strokeWidth={STROKE * 1.4} strokeLinejoin="round" />
            <path d="M 40,-132 Q 104,-110 112,84 L 70,84 Z" fill={C.goldDark} opacity={0.5} />
            <rect x={-150} y={84} width={300} height={34} rx={17} fill={C.goldDark} stroke={C.outline} strokeWidth={STROKE * 1.4} />
            <circle cx={0} cy={-150} r={22} fill={C.goldDark} stroke={C.outline} strokeWidth={STROKE * 1.2} />
            <circle cx={-ring * 2.4} cy={140} r={26} fill={C.red} stroke={C.outline} strokeWidth={STROKE * 1.2} />
          </g>
          {frame > 120
            ? [-1, 1].map((sg) =>
                [0, 1, 2].map((i) => <path key={`${sg}${i}`} d={`M ${sg * (170 + i * 30)},${-90 + i * 10} q ${sg * 26},70 0,140`} fill="none" stroke={C.red} strokeWidth={9} strokeLinecap="round" opacity={0.3 + 0.7 * Math.abs(Math.sin(frame * 0.3 + i))} />),
              )
            : null}
        </Panel>
      );
    },
  },
});
