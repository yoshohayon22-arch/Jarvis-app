import React from 'react';
import {C, STROKE} from '../theme';
import {blink, clamp, ease, rand, track} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {Courtier} from '../components/Courtier';
import {ROOM} from '../components/ThroneRoom';
import {Flash, Panel, ROOM_SHOTS, WORLD, pop, shots, voice} from '../scenes/common';
import {Palace} from './common';

// ÉPISODE 2 — SCÈNE 2 : l'anneau, le lin et le collier (v. 41-42).
const FLOOR = ROOM.floorY + 105;
const PX = 1330;

/** Gros plan : la main de Pharaon retire son anneau et le glisse au doigt de Yossef. */
const RingCloseUp: React.FC<{t: number; frame: number}> = ({t, frame}) => {
  // t : 0 = anneau au doigt de Pharaon, 0.5 = en l'air, 1 = au doigt de Yossef
  const rx = track(t, [[0, 1560], [0.35, 1700], [0.7, 1050], [1, 880]]);
  const ry = track(t, [[0, 1120], [0.35, 1060], [0.7, 1020], [1, 1110]]);
  const hand = (x: number, y: number, dir: 1 | -1, skin: string, shade: string, band: string) => (
    <g transform={`translate(${x},${y}) scale(${dir},1)`}>
      <path d="M -900,-90 L 0,-120 L 0,120 L -900,140 Z" fill={skin} stroke={C.outline} strokeWidth={STROKE * 2} strokeLinejoin="round" />
      <rect x={-520} y={-140} width={110} height={300} rx={20} fill={band} stroke={C.outline} strokeWidth={STROKE * 2} />
      <rect x={-60} y={-150} width={240} height={300} rx={110} fill={skin} stroke={C.outline} strokeWidth={STROKE * 2} />
      {/* doigts */}
      <rect x={110} y={-130} width={250} height={70} rx={35} fill={skin} stroke={C.outline} strokeWidth={STROKE * 2} />
      {[-50, 30, 100].map((fy, i) => (
        <rect key={i} x={110} y={fy} width={150 - i * 20} height={62} rx={31} fill={shade} stroke={C.outline} strokeWidth={STROKE * 2} />
      ))}
      <path d="M 20,-120 Q 60,-180 150,-170" fill="none" stroke={C.outline} strokeWidth={STROKE * 1.5} />
    </g>
  );
  return (
    <g>
      <rect width={2400} height={2200} fill="#7A3E2A" />
      <circle cx={1200} cy={1100} r={900} fill="#C9763A" opacity={0.5} />
      {Array.from({length: 18}).map((_, i) => (
        <circle key={i} cx={rand(i) * 2400} cy={rand(i + 4) * 2200} r={6 + rand(i + 9) * 10} fill="#FFE9A8" opacity={0.3 + 0.3 * Math.sin(frame * 0.1 + i)} />
      ))}
      {hand(1960, 1110, -1, C.skinPharaoh, C.skinPharaohShade, C.gold)}
      {hand(440, 1130, 1, C.skinYossef, C.skinYossefShade, '#FBF3E0')}
      {/* l'anneau, avec son sceau de lapis */}
      <g transform={`translate(${rx},${ry}) rotate(${(t - 0.5) * 40})`}>
        <ellipse rx={58} ry={78} fill="none" stroke={C.outline} strokeWidth={36} />
        <ellipse rx={58} ry={78} fill="none" stroke={C.gold} strokeWidth={24} />
        <ellipse cx={-10} cy={-30} rx={10} ry={24} fill={C.goldLight} opacity={0.8} />
        <g transform="translate(0,-92)">
          <ellipse rx={44} ry={30} fill={C.lapis} stroke={C.outline} strokeWidth={STROKE * 1.5} />
          <path d="M -16,0 L 16,0 M 0,-14 L 0,14" stroke={C.gold} strokeWidth={6} />
        </g>
      </g>
      {t > 0.95 ? (
        <g opacity={clamp((1 - t) * 20 + 1)}>
          {Array.from({length: 8}).map((_, i) => {
            const a = (i * Math.PI) / 4;
            const d = 150 + ((frame * 6) % 60);
            return <circle key={i} cx={880 + Math.cos(a) * d} cy={1060 + Math.sin(a) * d} r={10} fill={C.goldLight} />;
          })}
        </g>
      ) : null}
    </g>
  );
};

export const E2S02 = makeScene({
  id: 'E2S02',
  world: WORLD,
  steps: [
    {id: 'cour', kind: 'action', frames: 70},
    {id: 'p1', kind: 'line', audio: 'e2s02_01_pharaon', tail: 14},
    {id: 'r1', kind: 'rachi', audio: 'e2s02_02_rachi', side: 'right'},
    {id: 'anneau', kind: 'action', frames: 160},
    {id: 'r2', kind: 'rachi', audio: 'e2s02_03_rachi', side: 'right'},
    {id: 'habit', kind: 'action', frames: 190},
    {id: 'r3', kind: 'rachi', audio: 'e2s02_04_rachi', side: 'right'},
    {id: 'fin', kind: 'action', frames: 50},
  ],
  camera: (m) => {
    const A = m.at('anneau');
    return shots(
      [
        [0, 'wide'],
        [m.at('cour') + 40, 'wide'],
        [m.at('p1'), 'duo'],
        [A + 20, 'duo'],
        [A + 21, 'close'],
        [A + 130, 'close'],
        [A + 131, 'duo'],
        [m.at('habit'), 'duo'],
        [m.at('habit') + 110, 'duoUp'],
        [m.at('fin'), 'duoUp'],
        [m.end, 'wide'],
      ],
      {
        ...ROOM_SHOTS,
        duo: {l: [1110, 1450, 1250], p: [1100, 1420, 800]},
        duoUp: {l: [1050, 1380, 1000], p: [1000, 1350, 700]},
        close: {l: [1200, 1100, 2400], p: [1200, 1100, 1237]},
      },
    );
  },
  sfx: [
    {step: 'cour', offset: 0, file: 'sfx_trompettes', volume: 0.3},
    {step: 'anneau', offset: 22, file: 'sfx_foule', volume: 0.45, frames: 120},
    {step: 'anneau', offset: 120, file: 'sfx_medaillon', volume: 0.5},
    {step: 'habit', offset: 140, file: 'sfx_lumiere', volume: 0.45},
  ],
  render: (c) => {
    const {s} = c;
    const A = c.at('anneau');
    const H = c.at('habit');
    if (s > A + 20 && s <= A + 130) {
      return <RingCloseUp t={ease(s, A + 35, A + 115, 0, 1)} frame={s} />;
    }
    const v = voice(c, ['p1']);
    const ringed = s > A + 120;
    const dressed = s > H + 70;
    const collar = ease(s, H + 120, H + 150, 0, 1);
    const swirl = clamp(1 - Math.abs(s - (H + 70)) / 40);
    // Pharaon tend la main pour l'anneau, puis le collier.
    const armRing = s > A && s < A + 21;
    const armCollar = s > H + 100 && s < H + 160;
    return (
      <g>
        <Palace
          c={c}
          place={{x: PX, feet: 1840, scale: 0.86}}
          yx={940}
          light={ease(s, H + 130, H + 170, 0, 0.6)}
          yossef={{
            head: -2,
            mood: 'smile',
            eyeOpen: blink(s, 1),
            lookX: 0.8,
            lookY: -0.4,
            nearArm: armRing || (s > A + 120 && s < A + 160) ? [-70, -20] : [4, 6],
            farArm: [-6, -8],
            royal: dressed,
            ring: ringed,
            collar,
          }}
          pharaoh={{
            head: 3 + v.m * 2,
            lean: 4,
            arm: v.on ? [40 + v.g * 10, 76 + v.g * 20] : armRing || armCollar ? [78, 4] : [14, 62],
            mouth: v.m,
            mood: 'smile',
            brows: 0.8,
            eyeOpen: blink(s, 7, 90),
            lookX: -0.9,
            lookY: 0.5,
          }}
          mid={[0, 1, 2, 3, 4].map((i) => {
            const come = ease(s, i * 8, 50 + i * 8, -500, 0);
            return (
              <Courtier
                key={i}
                uid={`c2${i}`}
                x={90 + i * 128 + come}
                y={FLOOR - 40 + (i % 2 ? 26 : 0)}
                scale={0.86}
                frame={s}
                seed={i * 4}
                hat={(['band', 'cone', 'cloth', 'band', 'none'] as const)[i]}
                beard={i === 1}
                robe={['#2E7F8C', '#7A4FA0', '#A0452E', '#C9762A', '#3E8A5E'][i]}
                mood="smile"
                eyeOpen={blink(s, 30 + i)}
                lookX={0.9}
                mouth={s > A + 130 && s < A + 160 ? 0.3 + 0.3 * Math.sin(s * 0.8 + i) : 0}
                nod={s > A + 130 && s < A + 170 ? Math.sin(s * 0.4 + i) * 6 : 0}
              />
            );
          })}
        >
          {/* deux serviteurs habillent Yossef de lin blanc */}
          {[0, 1].map((i) => {
            const k = ease(s, H + 10, H + 40, 0, 1) * ease(s, H + 100, H + 130, 1, 0);
            if (k <= 0) return null;
            return (
              <g key={i} opacity={k}>
                <Courtier uid={`sv2${i}`} x={i === 0 ? 760 - (1 - k) * 200 : 1110 + (1 - k) * 200} y={FLOOR + 30} frame={s} dir={i === 0 ? 1 : -1} hat="cloth" robe="#D9C9A2" arm={[-70 + Math.sin(s * 0.5 + i) * 20, -30]} lookX={0.6} seed={i + 20} />
              </g>
            );
          })}
          {/* tourbillon de lin et étincelles au moment où l'habit change */}
          {swirl > 0
            ? Array.from({length: 14}).map((_, i) => {
                const a = i * 0.9 + s * 0.25;
                const r = 150 + 40 * Math.sin(i);
                return <path key={i} transform={`translate(${940 + Math.cos(a) * r},${FLOOR - 230 + Math.sin(a) * r * 1.2}) rotate(${a * 50})`} d="M -40,-14 Q 0,-30 40,-14 Q 0,10 -40,-14 Z" fill="#FFFFFF" stroke="#C9D8E4" strokeWidth={3} opacity={swirl} />;
              })
            : null}
        </Palace>
      </g>
    );
  },
  overlay: (c) => {
    const A = c.at('anneau');
    return (
      <>
        <Flash amount={clamp(1 - Math.abs(c.s - (A + 20.5)) / 5) * 0.7} />
        <Flash amount={clamp(1 - Math.abs(c.s - (A + 130.5)) / 5) * 0.7} />
        <Flash amount={clamp(1 - Math.abs(c.s - (c.at('habit') + 70)) / 8) * 0.8} />
      </>
    );
  },
  rachiExtra: {
    // « Donner » : élever quelqu'un, ou l'abaisser.
    r1: ({frame, width, height}) => {
      const up = ease(frame, 60, 140, 0, 1);
      const down = ease(frame, 250, 330, 0, 1);
      const fig = (x: number, y: number, col: string) => (
        <g transform={`translate(${x},${y})`}>
          <circle cy={-70} r={28} fill="#E6AE7C" stroke={C.outline} strokeWidth={STROKE} />
          <path d="M -30,-36 L 30,-36 L 40,40 L -40,40 Z" fill={col} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
        </g>
      );
      return (
        <Panel frame={frame} width={width} height={height}>
          <rect x={-200} y={40 - up * 120} width={150} height={60 + up * 120} fill={C.gold} stroke={C.outline} strokeWidth={STROKE} />
          {fig(-125, 0 - up * 120, C.lapis)}
          <path d="M -125,-200 l 0,-0" />
          <g opacity={up}>
            <path d="M -10,-60 l 0,-110 m -30,30 l 30,-30 l 30,30" fill="none" stroke="#3E8A5E" strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <path d={`M 50,170 L 250,170 L 250,${170 - (1 - down) * 60} L 50,${170 - (1 - down) * 60} Z`} fill={C.sandDark} stroke={C.outline} strokeWidth={STROKE} />
          {fig(150, 120 - (1 - down) * 60 + down * 40, '#8E8A84')}
          <g opacity={down}>
            <path d="M 280,-150 l 0,110 m -30,-30 l 30,30 l 30,-30" fill="none" stroke={C.red} strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </Panel>
      );
    },
    // Le roi donne son anneau : il nomme son second.
    r2: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <g transform={`translate(0,10) scale(${pop(frame, 10)})`}>
          <ellipse rx={90} ry={110} fill="none" stroke={C.outline} strokeWidth={46} />
          <ellipse rx={90} ry={110} fill="none" stroke={C.gold} strokeWidth={30} />
          <ellipse cy={-130} rx={60} ry={40} fill={C.lapis} stroke={C.outline} strokeWidth={STROKE * 1.4} />
          <path d="M -50,-200 L -50,-250 L -24,-226 L 0,-262 L 24,-226 L 50,-250 L 50,-200 Z" fill={C.goldLight} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
        </g>
      </Panel>
    ),
    // Ravid : des chaînons assemblés, comme les tapis (marvadim) et les rangées de pierres du parvis.
    r3: ({frame, width, height}) => {
      const n = Math.floor(clamp((frame - 10) / 90) * 8);
      return (
        <Panel frame={frame} width={width} height={height}>
          <g transform="translate(0,-110)">
            {Array.from({length: n}).map((_, i) => (
              <ellipse key={i} cx={-210 + i * 60} cy={0} rx={38} ry={24} fill="none" stroke={C.outline} strokeWidth={16} />
            ))}
            {Array.from({length: n}).map((_, i) => (
              <ellipse key={`g${i}`} cx={-210 + i * 60} cy={0} rx={38} ry={24} fill="none" stroke={C.gold} strokeWidth={8} />
            ))}
          </g>
          <g opacity={ease(frame, 260, 290, 0, 1)}>
            {Array.from({length: 4}).map((_, r) =>
              Array.from({length: 5}).map((__, k) => (
                <rect key={`${r}-${k}`} x={-240 + k * 96 + (r % 2) * 40} y={0 + r * 44} width={88} height={38} rx={6} fill={(r + k) % 2 ? C.red : C.turquoise} stroke={C.outline} strokeWidth={4} />
              )),
            )}
          </g>
        </Panel>
      );
    },
  },
});
