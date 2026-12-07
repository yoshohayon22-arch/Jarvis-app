import React from 'react';
import {C, STROKE} from '../theme';
import {blink, ease, track} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {cueFrame} from '../lib/words';
import {Cow, Stalk} from '../components/Dream';
import {Panel, ROOM_SHOTS, Thought, ThroneStage, WORLD, pharaohIdle, pop, shots, yossefTalk} from './common';

// SCÈNE 4 — « C'est un seul rêve » : les deux bulles se rejoignent, 7 + 7 années.
const Year: React.FC<{x: number; y: number; k: number; good: boolean}> = ({x, y, k, good}) =>
  k <= 0 ? null : (
    <g transform={`translate(${x},${y}) scale(${k})`}>
      <circle r={36} fill={good ? C.gold : '#A39A8C'} stroke={C.outline} strokeWidth={STROKE} />
      <circle r={22} fill={good ? C.goldLight : '#C2BAAD'} />
      {good ? <path d="M 0,14 L 0,-14 M -9,-4 L 0,-14 L 9,-4" fill="none" stroke={C.goldDark} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" /> : <path d="M -10,-10 L 10,10 M 10,-10 L -10,10" stroke="#7C7168" strokeWidth={6} strokeLinecap="round" />}
    </g>
  );

export const S04 = makeScene({
  id: 'S04',
  world: WORLD,
  steps: [
    {id: 'y1', kind: 'line', audio: 's04_01_yossef', tail: 16},
    {id: 'r1', kind: 'rachi', audio: 's04_02_rachi'},
    {id: 'fin', kind: 'action', frames: 30},
  ],
  camera: (m) =>
    shots(
      [
        [0, 'two'],
        [m.cue('y1', 'seul') - 10, 'bulles'],
        [m.cue('y1', 'Hachem') + 6, 'bulles'],
        [m.cue('y1', 'Hachem') + 40, 'yossefUp'],
        [m.cue('y1', 'les', 0) - 12, 'yossefUp'],
        [m.cue('y1', 'les', 0) + 16, 'bulles'],
        [m.end, 'two'],
      ],
      {...ROOM_SHOTS, bulles: {l: [1280, 1230, 1600], p: [1240, 1250, 1000]}},
    ),
  sfx: [{step: 'y1', offset: 70, file: 'sfx_lumiere', volume: 0.4}],
  render: (c) => {
    const {s} = c;
    const ONE = c.cue('y1', 'seul');
    const H = c.cue('y1', 'Hachem');
    const G1 = c.cue('y1', 'les', 0);
    const G2 = c.cue('y1', 'les', 1);
    const B = c.cue('y1', 'les', 2);
    const merge = ease(s, ONE - 4, ONE + 26, 0, 1);
    const light = track(s, [[H - 6, 0], [H + 40, 0.75], [G1, 0.75], [G1 + 30, 0.35]]);
    return (
      <ThroneStage
        c={c}
        light={light}
        yossef={yossefTalk(c, ['y1'], {
          head: s > H && s < G1 - 10 ? -18 : undefined,
          lookY: s > H && s < G1 - 10 ? -0.9 : -0.3,
          farArm: s > H && s < G1 - 10 ? [-140, -20] : s >= G1 ? [-120, -30] : undefined,
        })}
        pharaoh={pharaohIdle(c, [], {brows: track(s, [[0, 0.2], [ONE, 0.2], [ONE + 20, 1], [B, 0.8], [B + 20, 0.1]]), lean: 8, lookY: -0.1, lookX: -0.6})}
      >
        <Thought uid="v" x={1090 + merge * 170} y={1000} r={120} scale={pop(s, 8) * (1 - merge * 0.999 * (merge >= 1 ? 1 : 0))} tailTo={merge < 0.2 ? [1780, 980] : undefined}>
          <rect x={-140} y={-140} width={280} height={280} fill="#5B7FD0" />
          <rect x={-140} y={40} width={280} height={100} fill="#8FCB6B" />
          <Cow uid="s4c" x={0} y={84} fat frame={s} scale={0.62} />
        </Thought>
        <Thought uid="e" x={1430 - merge * 170} y={1000} r={120} scale={pop(s, 20) * (merge >= 1 ? 0 : 1)} tailTo={merge < 0.2 ? [1800, 1000] : undefined}>
          <rect x={-140} y={-140} width={280} height={280} fill="#5B7FD0" />
          <rect x={-140} y={70} width={280} height={70} fill="#E9C766" />
          <Stalk x={0} y={120} frame={s} dry={false} scale={0.27} />
        </Thought>
        {merge >= 1 ? (
          <Thought uid="un" x={1260} y={990} r={150} scale={0.8 + 0.2 * pop(s, ONE + 26)}>
            <rect x={-180} y={-180} width={360} height={360} fill="#5B7FD0" />
            <rect x={-180} y={60} width={360} height={120} fill="#8FCB6B" />
            <Cow uid="s4c2" x={-64} y={110} fat frame={s} scale={0.56} />
            <Stalk x={96} y={140} frame={s} dry={false} scale={0.3} />
          </Thought>
        ) : null}
        {/* sept bonnes années, puis sept années de famine */}
        {Array.from({length: 7}).map((_, i) => (
          <React.Fragment key={i}>
            <Year x={990 + i * 90} y={1215} k={pop(s, G1 + 14 + i * 5) + (s > G2 + i * 4 && s < G2 + i * 4 + 10 ? 0.18 : 0)} good />
            <Year x={990 + i * 90} y={1305} k={pop(s, B + 10 + i * 5)} good={false} />
          </React.Fragment>
        ))}
      </ThroneStage>
    );
  },
  rachiExtra: {
    // Les mêmes sept années, montrées deux fois ; « annoncé » = tout près, « montré » = plus loin.
    r1: ({frame, width, height}) => {
      const A = cueFrame('s04_02_rachi', 'annoncé', 0, 0.45);
      const M = cueFrame('s04_02_rachi', 'montré', 1, 0.8);
      return (
        <Panel frame={frame} width={width} height={height}>
          {Array.from({length: 7}).map((_, i) => (
            <Year key={i} x={-210 + i * 70} y={-70 - (frame > A && frame < A + 90 ? Math.abs(Math.sin((frame - A) * 0.2 + i)) * 14 : 0)} k={0.85 * pop(frame, 20 + i * 4)} good />
          ))}
          <g opacity={frame > M ? 1 : 0.35}>
            {Array.from({length: 7}).map((_, i) => (
              <Year key={i} x={-210 + i * 70} y={40} k={0.85 * pop(frame, 60 + i * 4)} good={false} />
            ))}
          </g>
          <rect x={-262} y={-6} width={524} height={92} rx={40} fill="#FFFFFF" opacity={frame > M ? 0 : 0.5} />
          <path d="M -230,150 L 230,150 M 230,150 l -26,-16 M 230,150 l -26,16" fill="none" stroke={C.outline} strokeWidth={8} strokeLinecap="round" />
          <circle cx={-230} cy={150} r={18} fill={C.red} stroke={C.outline} strokeWidth={STROKE} />
        </Panel>
      );
    },
  },
});
