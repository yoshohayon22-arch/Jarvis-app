import React from 'react';
import {C, STROKE} from '../theme';
import {blink, clamp, ease} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {DivineLight} from '../components/DivineLight';
import {Prison} from '../components/Sets';
import {Yossef} from '../components/Yossef';
import {Flash, Panel, Tag, pop, shots} from '../scenes/common';
import {viceroy} from './common';
import {Asnath, Baby, Person} from './props';
import {HOUSE, House} from './sets';

// ÉPISODE 2 — SCÈNE 7 : Menaché et Éphraïm (v. 50-52).
const FLOOR = HOUSE.floorY + 100;
const YX = 1000;
const AX = 1640;
const CRADLE = {x: 1320, y: FLOOR - 10};

/** Berceau d'osier. */
const Cradle: React.FC<{x: number; y: number; children?: React.ReactNode}> = ({x, y, children}) => (
  <g transform={`translate(${x},${y})`}>
    <path d="M -150,-110 Q -150,0 0,0 Q 150,0 150,-110 Z" fill="#C49A55" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
    {children}
    <path d="M -150,-110 Q -150,-20 0,-20 Q 150,-20 150,-110 L 150,-70 Q 150,20 0,20 Q -150,20 -150,-70 Z" fill="#D9B77A" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
    {[-100, -50, 0, 50, 100].map((px) => (
      <path key={px} d={`M ${px},-60 L ${px * 1.05},10`} stroke="#A67B3E" strokeWidth={6} />
    ))}
  </g>
);

/** Le souvenir flou : la prison, le puits, les frères. `amount` 1 = net, 0 = disparu. */
const Memory: React.FC<{amount: number; frame: number}> = ({amount, frame}) => {
  if (amount <= 0) return null;
  const blur = (1 - amount) * 14 + 3;
  return (
    <g opacity={amount * 0.85}>
      <defs>
        <filter id="mem-blur" x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation={blur} />
          <feColorMatrix type="saturate" values="0.25" />
        </filter>
        <clipPath id="mem-c1">
          <rect x={0} y={0} width={2400} height={2200} rx={260} />
        </clipPath>
      </defs>
      <g filter="url(#mem-blur)">
        {/* la prison */}
        <g transform="translate(140,560) scale(0.2)" clipPath="url(#mem-c1)">
          <Prison frame={frame} />
        </g>
        {/* le puits */}
        <g transform="translate(760,850)">
          <ellipse cx={0} cy={0} rx={150} ry={60} fill="#1E1A14" stroke="#5A4A3A" strokeWidth={26} />
          {[-120, -60, 0, 60, 120].map((px, i) => (
            <ellipse key={i} cx={px} cy={50 + Math.abs(px) * -0.2} rx={34} ry={22} fill="#8E8070" stroke={C.outline} strokeWidth={4} />
          ))}
        </g>
        {/* les frères, au loin */}
        <g transform="translate(1000,880)">
          {Array.from({length: 10}).map((_, i) => (
            <Person key={i} x={i * 56} y={0} scale={0.42} seed={i + 1200} frame={0} lookX={-0.5} />
          ))}
        </g>
      </g>
    </g>
  );
};

export const E2S07 = makeScene({
  id: 'E2S07',
  world: {w: HOUSE.w, h: HOUSE.h},
  bg: '#8E4E30',
  steps: [
    {id: 'maison', kind: 'action', frames: 40},
    {id: 'n1', kind: 'line', audio: 'e2s07_01_narrateur', tail: 20},
    {id: 'r1', kind: 'rachi', audio: 'e2s07_02_rachi', side: 'left'},
    {id: 'tient', kind: 'action', frames: 50},
    {id: 'y1', kind: 'line', audio: 'e2s07_03_yossef', tail: 40},
    {id: 'second', kind: 'action', frames: 50},
    {id: 'y2', kind: 'line', audio: 'e2s07_04_yossef', tail: 60},
  ],
  camera: (m) =>
    shots(
      [
        [0, 'large'],
        [m.at('n1') + 40, 'berceau'],
        [m.at('tient') - 1, 'berceau'],
        [m.at('tient') + 30, 'yossef'],
        [m.at('y1') + 40, 'souvenir'],
        [m.at('second') - 10, 'souvenir'],
        [m.at('second') + 30, 'deux'],
        [m.at('y2') + 60, 'fenetre'],
        [m.end, 'fenetre'],
      ],
      {
        large: {l: [1250, 1450, 2400], p: [1300, 1500, 1237]},
        berceau: {l: [1300, 1600, 1500], p: [1320, 1600, 900]},
        yossef: {l: [1200, 1550, 1300], p: [1130, 1550, 800]},
        souvenir: {l: [1150, 1300, 2300], p: [1000, 1350, 1237]},
        deux: {l: [1350, 1550, 1800], p: [1380, 1550, 1100]},
        fenetre: {l: [1450, 1400, 2300], p: [1500, 1450, 1237]},
      },
    ),
  render: (c) => {
    const {s} = c;
    const T = c.at('tient');
    const Y1 = c.at('y1');
    const SE = c.at('second');
    const Y2 = c.at('y2');
    const lift1 = ease(s, T + 10, T + 40, 0, 1);
    const lift2 = ease(s, SE + 10, SE + 40, 0, 1);
    const rock = Math.sin(s * 0.08) * 4;
    const mem = ease(s, Y1 + 10, Y1 + 40, 0, 1) * ease(s, Y1 + 90, SE, 1, 0);
    const glow = ease(s, Y2 + 30, Y2 + 120, 0, 1);
    const yWalk = ease(s, T, T + 20, 0, 1);
    const yx = YX + yWalk * 120;
    const baby1 = <g transform={`translate(10,40) rotate(${-15 + rock})`}><Baby frame={s} scale={0.85} seed={1} band={C.lapis} awake={s > Y1 + 60} /></g>;
    const baby2 = <g transform={`translate(10,40) rotate(${-15 - rock})`}><Baby frame={s} scale={0.85} seed={2} band={C.red} awake={s > Y2 + 40} /></g>;
    return (
      <g>
        <House frame={s} granaries={glow} sun={0.4 + glow * 0.6} />
        <Memory amount={mem} frame={s} />
        <DivineLight x={yx} floorY={FLOOR} amount={glow * 0.85} frame={c.frame} layer="back" />
        <Cradle x={CRADLE.x} y={CRADLE.y}>
          {lift1 < 1 ? (
            <g transform={`translate(-50,${-80 - lift1 * 200}) rotate(${lift1 * -20})`} opacity={1 - lift1}>
              <Baby frame={s} scale={0.8} seed={1} band={C.lapis} />
            </g>
          ) : null}
          {lift2 < 1 ? (
            <g transform={`translate(60,${-70 - lift2 * 200})`} opacity={1 - lift2}>
              <Baby frame={s} scale={0.8} seed={2} band={C.red} />
            </g>
          ) : null}
        </Cradle>
        <Yossef
          x={yx}
          y={FLOOR}
          scale={1.1}
          frame={s}
          pose={viceroy(c, ['y1', 'y2'], {
            walk: s > T && s < T + 20 ? 1 : 0,
            walkPhase: s * 0.3,
            nearArm: lift1 > 0.5 ? [-18 + rock * 0.5, -62] : [4, 6],
            held: lift1 > 0.5 ? baby1 : undefined,
            lookX: s > Y2 - 20 ? 0.9 : 0.6,
            lookY: s < Y2 ? 0.5 : -0.2,
            head: s < Y2 ? 6 : -4,
          })}
        />
        <Asnath
          x={AX}
          y={FLOOR}
          scale={1.05}
          frame={s}
          dir={-1}
          lookX={0.6}
          lookY={lift2 > 0.5 ? 0.5 : 0.1}
          nearArm={lift2 > 0.5 ? [-18 - rock * 0.5, -62] : [6, 8]}
          held={lift2 > 0.5 ? baby2 : undefined}
        />
        <DivineLight x={yx} floorY={FLOOR} amount={glow * 0.85} frame={c.frame} layer="front" />
      </g>
    );
  },
  overlay: (c) => (
    <>
      <Flash amount={ease(c.s, 0, 14, 1, 0)} color="#1E0F24" />
      <Tag c={c} text="Asnath" wx={AX + 10} wy={FLOOR - 470} at={20} duration={60} />
      <Tag c={c} text="Menaché" wx={YX + 200} wy={FLOOR - 400} at={c.at('y1') + 20} duration={80} />
      <Tag c={c} text="Éphraïm" wx={AX - 60} wy={FLOOR - 400} at={c.at('y2') + 20} duration={80} />
    </>
  ),
  rachiExtra: {
    // Pendant une famine, on partage la peine des autres : un pain rompu et partagé.
    r1: ({frame, width, height}) => {
      const split = ease(frame, 60, 100, 0, 1);
      return (
        <Panel frame={frame} width={width} height={height}>
          <g transform={`translate(0,0) scale(${pop(frame, 10)})`}>
            {[-1, 1].map((d) => (
              <g key={d} transform={`translate(${d * split * 70},${split * 10}) rotate(${d * split * 12})`}>
                <clipPath id={`bread-${d}`}>
                  <rect x={d < 0 ? -200 : 0} y={-200} width={200} height={400} />
                </clipPath>
                <g clipPath={`url(#bread-${d})`}>
                  <ellipse cx={0} cy={0} rx={150} ry={80} fill="#D9963E" stroke={C.outline} strokeWidth={STROKE} />
                  <path d="M -90,-30 q 20,-20 40,0 M -20,-40 q 20,-20 40,0 M 50,-30 q 20,-20 40,0" fill="none" stroke="#A86A24" strokeWidth={8} strokeLinecap="round" />
                </g>
              </g>
            ))}
          </g>
          <g opacity={ease(frame, 110, 140, 0, 1)}>
            <Person x={-160} y={250} scale={0.6} seed={1301} frame={frame} lookX={0.6} />
            <Person x={160} y={250} scale={0.6} seed={1302} frame={frame} lookX={-0.6} />
          </g>
          <g transform={`translate(0,-150) scale(${pop(frame, 180)})`}>
            <path d="M 0,30 C -60,-10 -50,-60 -20,-60 C 0,-60 0,-40 0,-30 C 0,-40 0,-60 20,-60 C 50,-60 60,-10 0,30 Z" fill={C.red} stroke={C.outline} strokeWidth={STROKE * 0.8} />
          </g>
        </Panel>
      );
    },
  },
});
