import React from 'react';
import {C, STROKE} from '../theme';
import {blink, ease} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {Yossef} from '../components/Yossef';
import {Courtier} from '../components/Courtier';
import {Flash, Panel, Tag, pop, shots} from '../scenes/common';
import {FAMILY, Hebrew, TEN} from './characters';
import {Family, HALL, Hall, Menache, Placed, governor, talk} from './common';
import {HALL_SPOTS} from './E4S00';
import {Arrow, MX, MY} from './E4S01';
import {W4} from './sets';

// ÉPISODE 4 — SCÈNE 2 : « Nous sommes coupables » (42, 21-23).

/** Souvenir flou : le puits et le jeune Yossef qui appelle à l'aide. */
export const PitMemory: React.FC<{amount: number; frame: number; x?: number; y?: number; s?: number}> = ({amount, frame, x = 900, y = 900, s = 1}) => {
  if (amount <= 0) return null;
  return (
    <g opacity={amount * 0.9} transform={`translate(${x},${y}) scale(${s})`}>
      <defs>
        <filter id="pit-blur" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation={2 + (1 - amount) * 10} />
          <feColorMatrix type="saturate" values="0.35" />
        </filter>
        <clipPath id="pit-hole">
          <ellipse cx={0} cy={0} rx={250} ry={90} />
        </clipPath>
      </defs>
      <g filter="url(#pit-blur)">
        <circle r={430} fill="#F4E6C8" opacity={0.75} />
        <ellipse cx={0} cy={0} rx={260} ry={96} fill="#1E1A14" stroke="#6E5A46" strokeWidth={34} />
        <g clipPath="url(#pit-hole)">
          <g transform="translate(0,330) scale(0.55)">
            <Yossef x={0} y={0} frame={frame} pose={{mood: 'worried', lookX: 0.2, lookY: -1, head: -10, nearArm: [-150 + Math.sin(frame * 0.3) * 12, -20], farArm: [-160, -20], mouth: 0.4 + 0.3 * Math.sin(frame * 0.4)}} />
          </g>
        </g>
        {[-210, -110, 0, 110, 210].map((px, i) => (
          <ellipse key={i} cx={px} cy={80 - Math.abs(px) * 0.2} rx={46} ry={28} fill="#8E8070" stroke={C.outline} strokeWidth={4} />
        ))}
      </g>
    </g>
  );
};

export const E4S02 = makeScene({
  id: 'E4S02',
  world: W4,
  bg: '#1E0F24',
  steps: [
    {id: 'groupe', kind: 'action', frames: 60},
    {id: 'f1', kind: 'line', audio: 'e4s02_01_frere', tail: 10},
    {id: 'r1', kind: 'rachi', audio: 'e4s02_02_rachi', side: 'right'},
    {id: 'r2', kind: 'rachi', audio: 'e4s02_03_rachi', side: 'right'},
    {id: 'ro', kind: 'line', audio: 'e4s02_04_reouven', tail: 14},
    {id: 'r3', kind: 'rachi', audio: 'e4s02_05_rachi', side: 'right'},
    {id: 'trouble', kind: 'action', frames: 50},
    {id: 'n1', kind: 'line', audio: 'e4s02_06_narrateur', tail: 10},
    {id: 'r4', kind: 'rachi', audio: 'e4s02_07_rachi', side: 'left'},
    {id: 'fin', kind: 'action', frames: 20},
  ],
  camera: (m) =>
    shots(
      [
        [0, 'large'],
        [m.at('f1') - 10, 'cercle'],
        [m.at('ro') - 1, 'cercle'],
        [m.at('ro') + 10, 'reouven'],
        [m.at('trouble') - 1, 'reouven'],
        [m.at('trouble'), 'yossef'],
        [m.at('n1') + 40, 'yossef'],
        [m.at('n1') + 100, 'large'],
        [m.end, 'large'],
      ],
      {
        large: {l: [1180, 1520, 2300], p: [1000, 1420, 1000]},
        cercle: {l: [650, 1550, 1700], p: [600, 1550, 1000]},
        reouven: {l: [600, 1650, 1300], p: [620, 1650, 820]},
        yossef: {l: [1700, 1350, 1000], p: [1720, 1380, 640]},
      },
    ),
  render: (c) => {
    const {s} = c;
    const G = c.at('groupe');
    const F = c.at('f1');
    const T = c.at('trouble');
    const huddle = ease(s, G + 10, G + 50, 0, 1);
    const mem = ease(s, F + 30, F + 70, 0, 1) * ease(s, c.endOf('f1') - 10, c.endOf('f1') + 10, 1, 0);
    // cercle des frères, à l'écart, à voix basse
    const circle: Record<string, [number, number, 1 | -1]> = {
      issachar: [260, 1880, 1],
      zevouloun: [450, 1860, 1],
      dan: [700, 1870, -1],
      naftali: [900, 1890, -1],
      gad: [1060, 1920, -1],
      acher: [300, 2020, 1],
      levi: [500, 2040, 1],
      chimon: [650, 2060, 1],
      reouven: [820, 2040, -1],
      yehouda: [1000, 2050, -1],
    };
    const list: Placed[] = TEN.map((who, i) => {
      const [hx, hy] = HALL_SPOTS[who];
      const [cx, cy, d] = circle[who];
      const x = hx + (cx - hx) * huddle;
      const y = hy + (cy - hy) * huddle;
      return {
        who,
        x,
        y,
        s: 0.95,
        dir: huddle > 0.5 ? d : 1,
        pose: talk(c, who === 'dan' ? ['f1'] : who === 'reouven' ? ['ro'] : [], {
          brow: who === 'chimon' || who === 'levi' ? 'hard' : 'sad',
          mood: 'worried',
          head: 10,
          lookY: 0.4,
          walk: s > G + 10 && s < G + 50 ? 1 : 0,
          walkPhase: s * 0.3 + i,
          tears: who === 'reouven' && s > c.at('ro') ? 0 : 0,
          eyeOpen: blink(s, i) * 0.85,
          ...(who === 'reouven' && c.speaking('ro') ? {brow: 'hard' as const} : {}),
        }, i),
      };
    });
    const troubled = s > T - 10;
    return (
      <Hall
        c={c}
        yossef={governor(c, [], {
          mood: troubled ? 'worried' : 'neutral',
          lookX: -0.9,
          lookY: 0.4,
          head: troubled ? 6 : 0,
          eyeOpen: troubled ? 0.75 : blink(s, 1),
        })}
        mid={<PitMemory amount={mem} frame={s} x={650} y={900} s={0.95} />}
      >
        <Family c={c} list={list} />
        <Menache c={c} x={MX} y={MY} dir={-1} lookX={0.4} />
      </Hall>
    );
  },
  overlay: (c) => (
    <>
      <Flash amount={ease(c.s, 0, 14, 1, 0)} color="#1E0F24" />
      <Tag c={c} text="Reouven, l'aîné" wx={820} wy={1600} at={c.at('ro') + 10} duration={80} />
    </>
  ),
  rachiExtra: {
    // « Aval » : le Targoum (rouleau) et le latin « verum » : vraiment
    r1: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <g transform={`translate(-120,0) scale(${pop(frame, 20)})`}>
          <rect x={-90} y={-120} width={180} height={240} rx={14} fill="#F2E2B8" stroke={C.outline} strokeWidth={STROKE} />
          <rect x={-110} y={-140} width={220} height={36} rx={18} fill="#8A552A" stroke={C.outline} strokeWidth={STROKE} />
          <rect x={-110} y={104} width={220} height={36} rx={18} fill="#8A552A" stroke={C.outline} strokeWidth={STROKE} />
          {[-70, -30, 10, 50].map((ly) => (
            <path key={ly} d={`M -60,${ly} L 60,${ly}`} stroke="#B89A6A" strokeWidth={9} strokeLinecap="round" />
          ))}
        </g>
        <g transform={`translate(140,0) scale(${pop(frame, 140)})`}>
          <circle r={90} fill={C.gold} stroke={C.outline} strokeWidth={STROKE} />
          <path d="M -40,0 L -10,32 L 44,-34" fill="none" stroke={C.outline} strokeWidth={18} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </Panel>
    ),
    // « ba'a » : du passé — le malheur est déjà là
    r2: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <g transform={`translate(-110,0) scale(${pop(frame, 20)})`}>
          <circle r={110} fill="#FBF3E0" stroke={C.outline} strokeWidth={STROKE} />
          <path d={`M 0,0 L 0,-80`} stroke={C.outline} strokeWidth={12} strokeLinecap="round" transform={`rotate(${-frame * 1.5})`} />
          <path d="M 0,0 L 50,0" stroke={C.outline} strokeWidth={12} strokeLinecap="round" />
          <circle r={12} fill={C.outline} />
        </g>
        <g opacity={ease(frame, 120, 140, 0, 1)}>
          <Arrow x={70} y={0} s={1} rot={180} />
        </g>
        <g transform={`translate(180,10) scale(${pop(frame, 160)})`}>
          <path d="M -70,40 Q -90,-20 -40,-40 Q -30,-90 20,-80 Q 70,-90 80,-30 Q 110,10 70,40 Z" fill="#5A5A6E" stroke={C.outline} strokeWidth={STROKE} />
          {[-40, 0, 40].map((rx, i) => (
            <path key={i} d={`M ${rx},${56 + ((frame + i * 10) % 30)} l -8,16`} stroke="#5DA9E9" strokeWidth={8} strokeLinecap="round" />
          ))}
        </g>
      </Panel>
    ),
    // « son sang aussi » : et aussi la peine du vieux père
    r3: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <g transform={`translate(0,190) scale(${pop(frame, 30) * 0.62})`}>
          <Hebrew x={0} y={0} uid="r3-yaakov" frame={frame} look={FAMILY.yaakov} pose={{staff: true, tears: 1, brow: 'sad', mood: 'worried', head: 10, lookY: 0.5, eyeOpen: 0.7}} />
        </g>
      </Panel>
    ),
    // l'interprète entre eux : Menaché, le propre fils de Yossef
    r4: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <g transform={`translate(-150,190) scale(${pop(frame, 20) * 0.5})`}>
          <Hebrew x={0} y={0} uid="r4-frere" frame={frame} look={FAMILY.reouven} pose={{mouth: Math.max(0, Math.sin(frame * 0.5)) * 0.6, lookX: 0.8}} />
        </g>
        <g transform={`translate(150,190) scale(${pop(frame, 40) * 0.5}) scale(-1,1)`}>
          <Yossef x={0} y={0} frame={frame} pose={{royal: true, collar: 1, ring: true, lookX: 0.6, mood: frame > 200 ? 'smile' : 'neutral'}} />
        </g>
        <g transform={`translate(0,200) scale(${pop(frame, 120) * 0.48})`}>
          <Courtier x={0} y={0} uid="r4-men" frame={frame} robe="#FFFFFF" trim={C.gold} skin="#E0A46E" hat="band" mouth={Math.max(0, Math.sin(frame * 0.7)) * 0.5} lookX={-0.6} />
        </g>
        <g opacity={ease(frame, 250, 280, 0, 1)} transform="translate(0,-160)">
          <path d="M 0,40 C -60,0 -50,-50 -20,-50 C 0,-50 0,-30 0,-20 C 0,-30 0,-50 20,-50 C 50,-50 60,0 0,40 Z" fill={C.red} stroke={C.outline} strokeWidth={STROKE * 0.8} />
        </g>
      </Panel>
    ),
  },
});

export {HALL};
