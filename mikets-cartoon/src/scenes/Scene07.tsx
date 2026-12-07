import React from 'react';
import {C, STROKE} from '../theme';
import {clamp, ease, track} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {cueFrame} from '../lib/words';
import {Granary, Sack} from '../components/Egypt';
import {MAP_CITIES, MapWorld} from '../components/Sets';
import {Yossef} from '../components/Yossef';
import {Panel, WORLD, pop, shots, yossefTalk} from './common';

// SCÈNE 7 — Le plan de Yossef, sur une grande carte de l'Égypte.
const Pin: React.FC<{x: number; y: number; k: number}> = ({x, y, k}) =>
  k <= 0 ? null : (
    <g transform={`translate(${x},${y}) scale(${k})`}>
      <path d="M -16,0 L -12,-40 L 12,-40 L 16,0 Z" fill={C.lapis} stroke={C.outline} strokeWidth={STROKE * 0.8} strokeLinejoin="round" />
      <circle cy={-54} r={17} fill="#D69A68" stroke={C.outline} strokeWidth={STROKE * 0.8} />
      <path d="M -17,-58 Q 0,-82 17,-58 Z" fill={C.gold} stroke={C.outline} strokeWidth={STROKE * 0.6} />
    </g>
  );

const Bread: React.FC = () => (
  <g>
    <path d="M -60,20 Q -70,-40 0,-44 Q 70,-40 60,20 Q 0,40 -60,20 Z" fill="#E3A95A" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
    <path d="M -30,-22 l 12,22 M 0,-28 l 12,24 M 30,-22 l 10,20" stroke="#B9793A" strokeWidth={6} strokeLinecap="round" />
  </g>
);

export const S07 = makeScene({
  id: 'S07',
  world: WORLD,
  bg: '#B67F3E',
  steps: [
    {id: 'carte', kind: 'action', frames: 50},
    {id: 'y1', kind: 'line', audio: 's07_01_yossef', tail: 12},
    {id: 'r1', kind: 'rachi', audio: 's07_02_rachi'},
    {id: 'y2', kind: 'line', audio: 's07_03_yossef', tail: 12},
    {id: 'r2', kind: 'rachi', audio: 's07_04_rachi'},
    {id: 'r3', kind: 'rachi', audio: 's07_05_rachi'},
    {id: 'y3', kind: 'line', audio: 's07_06_yossef', tail: 12},
    {id: 'r4', kind: 'rachi', audio: 's07_07_rachi'},
    {id: 'fin', kind: 'action', frames: 24},
  ],
  camera: (m) =>
    shots(
      [
        [0, 'large'],
        [m.at('y1'), 'large'],
        [m.cue('y1', 'commissaires', 0, 0.6), 'haut'],
        [m.at('y2') - 1, 'carte'],
        [m.at('y2') + 60, 'bas'],
        [m.at('y3') - 1, 'bas'],
        [m.at('y3') + 40, 'carte'],
        [m.end, 'large'],
      ],
      {
        large: {l: [1200, 1250, 2400], p: [1050, 1200, 1237]},
        carte: {l: [1330, 1120, 2000], p: [1300, 1150, 1237]},
        haut: {l: [1320, 850, 1500], p: [1380, 900, 1000]},
        bas: {l: [1330, 1400, 1500], p: [1380, 1400, 1000]},
      },
    ),
  render: (c) => {
    const {s} = c;
    const CM = c.cue('y1', 'commissaires', 0, 0.6);
    const Y2 = c.at('y2');
    const EN = c.cue('y2', 'entasse', 0, 0.45);
    const Y3 = c.at('y3');
    return (
      <g>
        <MapWorld frame={s} unroll={ease(s, 6, 46, 0.04, 1)}>
          {MAP_CITIES.map(([x, y], i) => {
            const g = pop(s, EN + i * 9);
            // les sacs voyagent des champs vers la ville
            const t = clamp((s - (Y2 + 16 + i * 10)) / 60);
            const side = i % 2 ? 1 : -1;
            return (
              <React.Fragment key={i}>
                {t > 0 && t < 1 ? <Sack x={x + side * 230 * (1 - t)} y={y + 30 - Math.sin(t * Math.PI) * 60} scale={0.8} /> : null}
                <Granary x={x + 100} y={y + 14} scale={0.8} pop={g} full={s > Y3 + 30 + i * 8} />
                {s >= Y3 ? [0, 1].map((j) => <Sack key={j} x={x + 176 + j * 40} y={y + 18} scale={0.7} pop={pop(s, Y3 + 20 + i * 8 + j * 6)} />) : null}
                <Pin x={x - 76} y={y + 12} k={1.5 * pop(s, CM + i * 7)} />
              </React.Fragment>
            );
          })}
          {/* « afin que l'Égypte ne disparaisse pas » : le pays s'illumine */}
          <rect x={800} y={260} width={1300} height={1680} fill={C.goldLight} opacity={0.22 * ease(s, Y3 + 110, Y3 + 170, 0, 1)} />
        </MapWorld>
        <Yossef
          x={430}
          y={1900}
          scale={1.5}
          frame={s}
          pose={yossefTalk(c, ['y1', 'y2', 'y3'], {
            farArm: [track(s, [[0, -6], [30, -110], [CM, -110], [CM + 20, -130], [Y2, -110], [Y2 + 60, -80], [Y3, -100]]), -14],
            lookX: 0.9,
            lookY: -0.2,
          })}
        />
      </g>
    );
  },
  rachiExtra: {
    // 'hamouchim : équipés, prêts — un sac sur l'épaule, on se met en route.
    r1: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(${-150 + i * 150},${60 - Math.abs(Math.sin(frame * 0.16 + i)) * 14})`}>
            <Pin x={0} y={60} k={2 * pop(frame, 50 + i * 12)} />
            <Sack x={34} y={10} scale={0.9} pop={pop(frame, 90 + i * 12)} />
          </g>
        ))}
      </Panel>
    ),
    // Le jeu du mot « okhel » : le nom (la nourriture) s'appuie au début, le verbe (il mange) à la fin.
    r2: ({frame, width, height}) => {
      const A = cueFrame('s07_04_rachi', 'okhel', 1, 0.42);
      const B = cueFrame('s07_04_rachi', 'okhel', 2, 0.74);
      const beat = (at: number) => 1 + 0.5 * clamp(1 - Math.abs(frame - at - 6) / 12);
      const chew = frame > B ? Math.abs(Math.sin(frame * 0.4)) : 0;
      return (
        <Panel frame={frame} width={width} height={height}>
          <path d="M 0,-190 L 0,190" stroke={C.gold} strokeWidth={6} strokeDasharray="14 12" />
          <g transform="translate(-140,-70) scale(1.3)" opacity={frame > A - 30 ? 1 : 0.25}>
            <g transform={`scale(${pop(frame, 20)})`}>
              <Bread />
            </g>
            <circle cx={-34} cy={130} r={30 * beat(A)} fill={C.red} stroke={C.outline} strokeWidth={STROKE} />
            <circle cx={40} cy={130} r={16} fill={C.sandDark} stroke={C.outline} strokeWidth={STROKE} />
          </g>
          <g transform="translate(140,-70) scale(1.3)" opacity={frame > B - 30 ? 1 : 0.25}>
            <g transform={`scale(${pop(frame, 34)})`}>
              <circle r={62} fill="#E6AE7C" stroke={C.outline} strokeWidth={STROKE} />
              <circle cx={-20} cy={-14} r={8} fill={C.hair} />
              <circle cx={22} cy={-14} r={8} fill={C.hair} />
              <ellipse cx={0} cy={24} rx={24} ry={6 + chew * 16} fill={C.mouth} stroke={C.outline} strokeWidth={STROKE * 0.8} />
              <g transform="translate(64,30) scale(0.4)">
                <Bread />
              </g>
            </g>
            <circle cx={-40} cy={130} r={16} fill={C.sandDark} stroke={C.outline} strokeWidth={STROKE} />
            <circle cx={34} cy={130} r={30 * beat(B)} fill={C.red} stroke={C.outline} strokeWidth={STROKE} />
          </g>
        </Panel>
      );
    },
    // « Sous la main de Pharaon » : sous son autorité, dans ses entrepôts.
    r3: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <Granary x={-110} y={170} scale={1.1} pop={pop(frame, 20)} full />
        <Granary x={90} y={170} scale={1.3} pop={pop(frame, 34)} full />
        <g transform={`translate(0,${-250 + ease(frame, 50, 80, 0, 70)})`}>
          <path d="M -150,0 Q -160,60 -110,70 L 110,70 Q 170,60 150,10 Q 60,-30 -150,0 Z" fill={C.skinPharaoh} stroke={C.outline} strokeWidth={STROKE * 1.3} strokeLinejoin="round" />
          <rect x={-190} y={-16} width={70} height={70} rx={14} fill={C.gold} stroke={C.outline} strokeWidth={STROKE * 1.3} />
        </g>
      </Panel>
    ),
    r4: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Sack key={i} x={-110 + (i % 3) * 110 + (i > 2 ? 55 : 0)} y={i > 2 ? 60 : 160} scale={1.7} pop={pop(frame, 16 + i * 9)} />
        ))}
      </Panel>
    ),
  },
});
