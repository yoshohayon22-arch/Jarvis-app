import React from 'react';
import {C, STROKE} from '../theme';
import {blink, ease} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {Flash, Panel, Tag, pop, shots} from '../scenes/common';
import {FAMILY, Hebrew, TEN} from './characters';
import {Family, Guard, HALL, Hall, Placed, governor} from './common';
import {HALL_SPOTS} from './E4S00';
import {W4} from './sets';
import {Rope} from './props';

// ÉPISODE 4 — SCÈNE 3 : les larmes de Yossef, Chimon en prison (42, 24).

const COL = 2010;
const HIDE = 2190;
const CH = {x: 1180, y: 2080};

/** Colonne de premier plan derrière laquelle Yossef se cache pour pleurer. */
const FrontColumn: React.FC<{x: number}> = ({x}) => (
  <g transform={`translate(${x},0)`}>
    <rect x={-70} y={0} width={140} height={2200} fill="#E9C98C" stroke={C.outline} strokeWidth={STROKE} />
    <rect x={-70} y={0} width={30} height={2200} fill="#FFFFFF" opacity={0.25} />
    {[700, 740, 1300, 1340].map((by, i) => (
      <rect key={by} x={-70} y={by} width={140} height={24} fill={i % 2 ? C.gold : C.lapis} stroke={C.outline} strokeWidth={3} />
    ))}
  </g>
);

/** Larmes qui coulent depuis l'œil de Yossef (repère du décor). */
export const Tears: React.FC<{x: number; y: number; frame: number; amount: number; s?: number}> = ({x, y, frame, amount, s = 1}) =>
  amount > 0 ? (
    <g opacity={amount} transform={`translate(${x},${y}) scale(${s})`}>
      {[0, 1].map((k) => {
        const t = (frame * 0.025 + k * 0.5) % 1;
        return (
          <path
            key={k}
            transform={`translate(${k ? -34 : 0},${t * 70}) scale(${0.8 + t * 0.3})`}
            d="M 0,-14 C 7,-2 11,5 11,10 A 11,11 0 0 1 -11,10 C -11,5 -7,-2 0,-14 Z"
            fill="#8FD3FF"
            stroke="#2E6FA8"
            strokeWidth={3}
            opacity={1 - t * 0.5}
          />
        );
      })}
    </g>
  ) : null;

export const E4S03 = makeScene({
  id: 'E4S03',
  world: W4,
  bg: '#1E0F24',
  steps: [
    {id: 'detour', kind: 'action', frames: 70},
    {id: 'r1', kind: 'rachi', audio: 'e4s03_01_rachi', side: 'left'},
    {id: 'revient', kind: 'action', frames: 80},
    {id: 'n1', kind: 'line', audio: 'e4s03_02_narrateur', tail: 50},
    {id: 'r2', kind: 'rachi', audio: 'e4s03_03_rachi', side: 'right'},
    {id: 'depart', kind: 'action', frames: 150},
    {id: 'r3', kind: 'rachi', audio: 'e4s03_04_rachi', side: 'right'},
    {id: 'fin', kind: 'action', frames: 30},
  ],
  camera: (m) =>
    shots(
      [
        [0, 'large'],
        [m.at('detour') + 30, 'large'],
        [m.at('detour') + 60, 'pleurs'],
        [m.at('revient') + 30, 'pleurs'],
        [m.at('revient') + 60, 'large'],
        [m.at('n1') + 20, 'chimon'],
        [m.at('depart') + 20, 'chimon'],
        [m.at('depart') + 50, 'large'],
        [m.at('depart') + 100, 'large'],
        [m.at('depart') + 130, 'repas'],
        [m.end, 'repas'],
      ],
      {
        large: {l: [1180, 1520, 2300], p: [1100, 1420, 1000]},
        pleurs: {l: [2050, 1450, 1100], p: [2120, 1450, 640]},
        chimon: {l: [1100, 1620, 1400], p: [1150, 1650, 900]},
        repas: {l: [1250, 1700, 1200], p: [1250, 1700, 800]},
      },
    ),
  render: (c) => {
    const {s} = c;
    const D = c.at('detour');
    const R = c.at('revient');
    const N = c.at('n1');
    const P = c.at('depart');
    const away = ease(s, D + 10, D + 50, 0, 1);
    const back = ease(s, R + 10, R + 45, 0, 1);
    const yx = HALL.yx + (HIDE - HALL.yx) * away * (1 - back);
    const walking = (s > D + 10 && s < D + 50) || (s > R + 10 && s < R + 45);
    const crying = ease(s, D + 40, D + 60, 0, 1) * ease(s, R, R + 20, 1, 0);
    const wipe = s > R && s < R + 18;
    const point = ease(s, R + 50, R + 62, 0, 1) * ease(s, N + 60, N + 80, 1, 0);
    const chosen = ease(s, R + 60, R + 90, 0, 1);
    const guards = ease(s, N + 10, N + 50, 0, 1);
    const bound = s > N + 50 && s < P + 90;
    const leave = ease(s, P + 10, P + 90, 0, 1, (t) => t);
    const meal = ease(s, P + 100, P + 130, 0, 1);
    const list: Placed[] = TEN.map((who, i) => {
      const [hx, hy] = HALL_SPOTS[who];
      if (who === 'chimon') {
        return {
          who,
          x: hx + (CH.x - hx) * chosen,
          y: hy + (CH.y - hy) * chosen,
          s: 0.95,
          pose: {
            brow: meal > 0.5 ? 'calm' : 'hard',
            mood: meal > 0.5 ? 'smile' : 'worried',
            lookX: meal > 0.5 ? 0.3 : -0.6,
            lookY: meal > 0.5 ? 0.6 : 0,
            nearArm: bound ? [24, -30] : meal > 0.5 ? [-40, -60] : [4, 6],
            farArm: bound ? [30, -40] : [-6, -8],
            walk: s > R + 60 && s < R + 90 ? 1 : 0,
            walkPhase: s * 0.3,
            eyeOpen: blink(s, 3),
          },
        };
      }
      return {
        who,
        x: hx - leave * 1700,
        y: hy,
        s: 0.95,
        dir: leave > 0 ? -1 : 1,
        pose: {
          brow: who === 'levi' ? 'hard' : 'sad',
          mood: 'worried',
          lookX: leave > 0 ? -0.9 : 0.8,
          head: leave > 0 ? -6 : 4,
          walk: leave > 0 && leave < 1 ? 1 : 0,
          walkPhase: s * 0.28 + i,
          eyeOpen: blink(s, i),
          shake: s > R + 60 && s < N + 60 ? 1 : 0,
        },
      };
    });
    return (
      <Hall
        c={c}
        yx={yx}
        yossef={governor(c, [], {
          walk: walking ? 1 : 0,
          walkPhase: s * 0.3,
          mood: crying > 0.3 ? 'worried' : 'neutral',
          head: crying > 0.3 ? 12 : 0,
          eyeOpen: crying > 0.3 ? 0.55 : blink(s, 1),
          lookX: away > 0.5 && back < 0.5 ? 0.6 : -0.8,
          lookY: crying > 0.3 ? 0.7 : 0.3,
          nearArm: wipe ? [-150, -60] : point > 0 ? [-100 * point, -6 * point] : [4, 6],
        })}
        light={crying * 0.7}
      >
        <Tears x={yx - 22} y={HALL.yy - 372} frame={c.frame} amount={crying} />
        <FrontColumn x={COL} />
        <Family c={c} list={list} />
        {bound && chosen > 0.5 ? <Rope x={CH.x + 4} y={CH.y - 190} w={130} /> : null}
        {guards > 0 ? (
          <g opacity={guards}>
            <Guard c={c} x={CH.x + 170 + (1 - guards) * 400} y={CH.y + 20} seed={1} />
            <Guard c={c} x={CH.x - 170 + (1 - guards) * 600} y={CH.y - 30} seed={2} dir={1} />
          </g>
        ) : null}
        {meal > 0 ? (
          <g transform={`translate(${CH.x + 150},${CH.y + 20}) scale(${meal})`}>
            <rect x={-90} y={-60} width={180} height={60} rx={10} fill="#8A552A" stroke={C.outline} strokeWidth={STROKE} />
            <ellipse cx={-30} cy={-72} rx={50} ry={18} fill="#D9963E" stroke={C.outline} strokeWidth={STROKE} />
            <path d="M 30,-60 L 70,-60 L 64,-110 L 36,-110 Z" fill={C.gold} stroke={C.outline} strokeWidth={STROKE} />
          </g>
        ) : null}
      </Hall>
    );
  },
  overlay: (c) => (
    <>
      <Flash amount={ease(c.s, 0, 14, 1, 0)} color="#1E0F24" />
      <Tag c={c} text="Chimon" wx={CH.x + 10} wy={CH.y - 470} at={c.at('n1') + 10} duration={70} />
      <Tag c={c} text="Lévi" wx={HALL_SPOTS.levi[0] + 10} wy={HALL_SPOTS.levi[1] - 460} at={c.at('n1') + 50} duration={60} />
    </>
  ),
  rachiExtra: {
    // Yossef pleure seul : il les a entendus regretter
    r1: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <g transform={`translate(-130,190) scale(${pop(frame, 20) * 0.5})`}>
          <Hebrew x={0} y={0} uid="p1-r" frame={frame} look={FAMILY.reouven} pose={{brow: 'sad', mood: 'worried', head: 12, tears: 1, eyeOpen: 0.6}} />
        </g>
        <g transform={`translate(-10,200) scale(${pop(frame, 40) * 0.45})`}>
          <Hebrew x={0} y={0} uid="p1-y" frame={frame} look={FAMILY.yehouda} pose={{brow: 'sad', mood: 'worried', head: 12, eyeOpen: 0.6}} />
        </g>
        <g transform={`translate(180,-40) scale(${pop(frame, 150)})`}>
          <path d="M 0,40 C -60,0 -50,-50 -20,-50 C 0,-50 0,-30 0,-20 C 0,-30 0,-50 20,-50 C 50,-50 60,0 0,40 Z" fill={C.red} stroke={C.outline} strokeWidth={STROKE * 0.8} />
          <Tears x={0} y={70} frame={frame} amount={1} />
        </g>
      </Panel>
    ),
    // Pourquoi Chimon ? Le puits ; puis Chimon séparé de Lévi
    r2: ({frame, width, height}) => {
      const split = ease(frame, 300, 360, 0, 1);
      return (
        <Panel frame={frame} width={width} height={height}>
          <g opacity={ease(frame, 280, 300, 1, 0)} transform={`translate(0,40) scale(${pop(frame, 20)})`}>
            <ellipse cx={0} cy={60} rx={170} ry={60} fill="#1E1A14" stroke="#6E5A46" strokeWidth={26} />
            <g transform="translate(-170,180) scale(0.45)">
              <Hebrew x={0} y={0} uid="p2-c0" frame={frame} look={FAMILY.chimon} pose={{brow: 'hard', lookX: 0.8, lookY: 0.4}} />
            </g>
          </g>
          <g opacity={ease(frame, 300, 320, 0, 1)}>
            <g transform={`translate(${-60 - split * 120},190) scale(0.48)`}>
              <Hebrew x={0} y={0} uid="p2-c" frame={frame} look={FAMILY.chimon} pose={{brow: 'hard', lookX: 0.8}} />
            </g>
            <g transform={`translate(${60 + split * 120},190) scale(0.48)`}>
              <Hebrew x={0} y={0} uid="p2-l" frame={frame} look={FAMILY.levi} dir={-1} pose={{brow: 'hard', lookX: 0.8}} />
            </g>
            <rect x={-12} y={-200} width={24} height={400 * split} fill={C.gold} stroke={C.outline} strokeWidth={4} />
          </g>
        </Panel>
      );
    },
    // dès leur départ : libéré, nourri
    r3: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <g transform={`translate(-60,200) scale(${pop(frame, 20) * 0.55})`}>
          <Hebrew x={0} y={0} uid="p3-c" frame={frame} look={FAMILY.chimon} pose={{mood: 'smile', lookX: 0.6, lookY: 0.5, nearArm: [-40, -60 + Math.sin(frame * 0.2) * 10], mouth: Math.max(0, Math.sin(frame * 0.3)) * 0.4}} />
        </g>
        <g transform={`translate(140,120) scale(${pop(frame, 60)})`}>
          <ellipse cx={0} cy={0} rx={80} ry={24} fill="#D9963E" stroke={C.outline} strokeWidth={STROKE} />
          <path d="M 70,-10 L 110,-10 L 104,-70 L 76,-70 Z" fill={C.gold} stroke={C.outline} strokeWidth={STROKE} />
        </g>
      </Panel>
    ),
  },
});
