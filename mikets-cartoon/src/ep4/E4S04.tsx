import React from 'react';
import {C, STROKE} from '../theme';
import {blink, ease} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {Courtier} from '../components/Courtier';
import {Yossef} from '../components/Yossef';
import {Flash, Panel, Tag, pop, shots} from '../scenes/common';
import {ProvisionSack} from '../ep2/common';
import {FAMILY, Hebrew, Member} from './characters';
import {Family, Placed, governor, talk} from './common';
import {Donkey, OilLamp, Purse} from './props';
import {InnNight, W4, Warehouse} from './sets';

// ÉPISODE 4 — SCÈNE 4 : l'argent dans le sac (42, 25-28).

const FL = W4.floor;
const NINE: Member[] = ['reouven', 'levi', 'yehouda', 'issachar', 'zevouloun', 'dan', 'naftali', 'gad', 'acher'];

/** Sac de blé ouvert, avec la bourse qui en sort (`purse` 0..1). */
const OpenSack: React.FC<{x: number; y: number; s?: number; purse?: number; glow?: number}> = ({x, y, s = 1, purse = 0, glow = 0}) => (
  <g transform={`translate(${x},${y}) scale(${s})`}>
    <path d="M -80,0 Q -100,-120 -60,-170 L 60,-170 Q 100,-120 80,0 Q 0,16 -80,0 Z" fill="#D9B77A" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
    <ellipse cx={0} cy={-170} rx={62} ry={18} fill={C.gold} stroke={C.outline} strokeWidth={STROKE} />
    {purse > 0 ? <Purse x={10} y={-180 - purse * 40} s={0.9} glow={glow} /> : null}
  </g>
);

export const E4S04 = makeScene({
  id: 'E4S04',
  world: W4,
  bg: '#1E0F24',
  steps: [
    {id: 'entrepot', kind: 'action', frames: 40},
    {id: 'n1', kind: 'line', audio: 'e4s04_01_narrateur', tail: 30},
    {id: 'nuit', kind: 'action', frames: 80},
    {id: 'r1', kind: 'rachi', audio: 'e4s04_02_rachi', side: 'right'},
    {id: 'l1', kind: 'line', audio: 'e4s04_03_levi', tail: 14},
    {id: 'r2', kind: 'rachi', audio: 'e4s04_04_rachi', side: 'right'},
    {id: 'peur', kind: 'action', frames: 40},
    {id: 'fr', kind: 'line', audio: 'e4s04_05_freres', tail: 20},
    {id: 'r3', kind: 'rachi', audio: 'e4s04_06_rachi', side: 'right'},
    {id: 'fin', kind: 'action', frames: 30},
  ],
  camera: (m) => {
    const load = m.cue('n1', 'chargerent', 0, 0.75) - 6;
    return shots(
      [
        [0, 'entrepot'],
        [m.cue('n1', 'argent', 0, 0.4) - 10, 'entrepot'],
        [m.cue('n1', 'argent', 0, 0.4) + 10, 'sacs'],
        [load - 1, 'sacs'],
        [load, 'chargent'],
        [m.at('nuit') - 1, 'chargent'],
        [m.at('nuit'), 'auberge'],
        [m.at('nuit') + 40, 'levi'],
        [m.at('peur') - 1, 'levi'],
        [m.at('peur'), 'groupe'],
        [m.end, 'groupe'],
      ],
      {
        entrepot: {l: [1200, 1450, 2400], p: [1100, 1500, 1237]},
        sacs: {l: [1300, 1600, 1400], p: [1300, 1600, 850]},
        chargent: {l: [1100, 1600, 2200], p: [1000, 1600, 1237]},
        auberge: {l: [1200, 1450, 2400], p: [900, 1500, 1237]},
        levi: {l: [900, 1650, 1300], p: [880, 1650, 820]},
        groupe: {l: [950, 1620, 1900], p: [900, 1650, 1150]},
      },
    );
  },
  render: (c) => {
    const {s} = c;
    const nuit = c.at('nuit');
    const sign = c.cue('n1', 'argent', 0, 0.4);
    const load = c.cue('n1', 'chargerent', 0, 0.75) - 6;
    if (s < nuit) {
      if (s < load) {
        // les serviteurs remplissent les sacs ; Yossef fait un signe discret
        const slip = ease(s, sign + 20, sign + 50, 0, 1);
        const scoop = Math.sin(s * 0.18);
        return (
          <g>
            <Warehouse frame={s} />
            <g transform="translate(2050,0) scale(-1,1) translate(-2050,0)">
              <Yossef x={2050} y={FL - 30} scale={1.05} frame={s} pose={governor(c, [], {lookX: 0.8, lookY: 0.4, nearArm: s > sign - 10 && s < sign + 30 ? [-60, -60] : [4, 6], mood: 'neutral'})} />
            </g>
            {[0, 1, 2, 3].map((i) => (
              <g key={i}>
                <OpenSack x={600 + i * 300} y={FL + 60} purse={i === 1 ? slip : 0} />
                <Courtier x={500 + i * 300} y={FL + 80} uid={`serv${i}`} frame={s} scale={0.85} robe={i % 2 ? '#2DBDAE' : '#C9762A'} hat="cloth" arm={i === 1 && slip > 0 && slip < 1 ? [-60, -40] : [-30 + scoop * 20, -60]} eyeOpen={blink(s, i + 60)} seed={i} />
              </g>
            ))}
          </g>
        );
      }
      // ils chargent les ânes et partent
      const go = ease(s, load + 20, nuit, 0, 1, (t) => t);
      return (
        <g>
          <Warehouse frame={s} />
          <Donkey x={1500 - go * 1600} y={FL + 70} frame={s} walk={go > 0 ? 1 : 0} phase={s * 0.25} dir={-1} />
          <Donkey x={1900 - go * 1600} y={FL + 120} frame={s} walk={go > 0 ? 1 : 0} phase={s * 0.25 + 1} dir={-1} />
          <Family
            c={c}
            list={NINE.map((who, i) => ({who, x: 700 + i * 170 - go * 1600, y: FL + 40 + (i % 2) * 70, s: 0.9, dir: -1 as const, pose: {walk: go > 0 ? 1 : 0, walkPhase: s * 0.28 + i, lookX: 0.6, eyeOpen: blink(s, i)}}))}
          />
        </g>
      );
    }
    // la nuit, à l'auberge
    const open = ease(s, nuit + 30, nuit + 60, 0, 1);
    const P = c.at('peur');
    const scared = s > P - 10;
    const lx = 820;
    const list: Placed[] = NINE.filter((w) => w !== 'levi').map((who, i) => ({
      who,
      x: 1150 + (i % 4) * 190 + (i >= 4 ? 90 : 0),
      y: FL + (i >= 4 ? 120 : 20),
      s: 0.92,
      dir: -1,
      pose: talk(c, ['fr'], {brow: scared ? 'fear' : 'calm', mood: scared ? 'worried' : 'neutral', lookX: 0.6, shake: scared ? 1.2 : 0, eyeOpen: blink(s, i), kneel: i >= 4 ? 0.8 : 0}, i),
    }));
    return (
      <g>
        <InnNight frame={s} />
        <Donkey x={420} y={FL + 70} frame={s} dir={1} head={20} />
        <OpenSack x={600} y={FL + 90} s={0.9} purse={open} glow={open} />
        <Family c={c} list={list} />
        <Hebrew
          x={lx}
          y={FL + 100}
          uid="levi"
          frame={s}
          look={FAMILY.levi}
          dir={-1}
          pose={talk(c, ['l1'], {brow: open > 0.5 ? 'fear' : 'hard', mood: open > 0.5 ? 'worried' : 'neutral', lookY: 0.5, lookX: 0.7, kneel: open > 0.5 && s < c.at('l1') ? 0.6 : 0, eyeOpen: open > 0.5 ? 1 : blink(s, 9), shake: s > P ? 1 : 0}, 9)}
        />
        <OilLamp x={1200} y={FL + 230} frame={c.frame} s={1.2} />
      </g>
    );
  },
  overlay: (c) => (
    <>
      <Flash amount={ease(c.s, 0, 14, 1, 0)} color="#1E0F24" />
      <Tag c={c} text="Les serviteurs de Yossef" size={0.85} wx={950} wy={FL - 330} at={22} duration={80} />
      <Flash amount={ease(c.s, c.at('nuit') - 10, c.at('nuit'), 0, 0.9) * ease(c.s, c.at('nuit'), c.at('nuit') + 14, 1, 0)} color="#0A0A20" />
      <Tag c={c} text="Lévi" wx={830} wy={FL - 360} at={c.at('nuit') + 40} duration={60} />
    </>
  ),
  rachiExtra: {
    // « l'un » : Lévi, resté seul sans Chimon ; l'auberge, lieu de la nuit ; un autre mot pour « sac »
    r1: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <g transform={`translate(-60,180) scale(${pop(frame, 20) * 0.5})`}>
          <Hebrew x={0} y={0} uid="q1-l" frame={frame} look={FAMILY.levi} pose={{brow: 'sad', mood: 'worried', lookX: -0.8}} />
        </g>
        <g opacity={ease(frame, 40, 70, 0.9, 0.25)} transform="translate(-200,180) scale(0.5)">
          <Hebrew x={0} y={0} uid="q1-c" frame={frame} look={FAMILY.chimon} pose={{brow: 'hard'}} />
        </g>
        <g transform={`translate(160,-110) scale(${pop(frame, 200)})`}>
          <circle r={50} fill="#F4F0D8" stroke={C.outline} strokeWidth={STROKE} />
          <circle cx={22} cy={-12} r={44} fill="#FBF3E0" />
        </g>
        <g transform={`translate(170,120) scale(${pop(frame, 330)})`}>
          <ProvisionSack x={0} y={0} s={0.9} />
        </g>
      </Panel>
    ),
    // « le voici aussi » : l'argent, en plus du blé
    r2: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <g transform={`translate(-130,20) scale(${pop(frame, 20)})`}>
          <ProvisionSack x={0} y={0} s={1.3} />
        </g>
        <g transform={`translate(0,0) scale(${pop(frame, 50)})`}>
          <rect x={-40} y={-10} width={80} height={20} rx={8} fill={C.gold} stroke={C.outline} strokeWidth={4} />
          <rect x={-10} y={-40} width={20} height={80} rx={8} fill={C.gold} stroke={C.outline} strokeWidth={4} />
        </g>
        <g transform={`translate(140,20) scale(${pop(frame, 70)})`}>
          <Purse s={1.6} open={ease(frame, 80, 110, 0, 1)} glow={1} />
        </g>
      </Panel>
    ),
    // la peur d'être accusés : un piège se referme autour de l'argent
    r3: ({frame, width, height}) => {
      const drop = ease(frame, 150, 190, -260, 0);
      return (
        <Panel frame={frame} width={width} height={height}>
          <g transform={`translate(0,120) scale(${pop(frame, 20)})`}>
            <Purse s={1.4} glow={0.5} />
          </g>
          <g transform={`translate(0,${drop})`} opacity={ease(frame, 150, 160, 0, 1)}>
            <path d="M -150,170 L -150,-60 Q 0,-170 150,-60 L 150,170" fill="none" stroke={C.outline} strokeWidth={14} />
            {[-100, -50, 0, 50, 100].map((bx) => (
              <path key={bx} d={`M ${bx},170 L ${bx},${-90 - (100 - Math.abs(bx)) * 0.5}`} stroke="#5A4A3A" strokeWidth={10} />
            ))}
          </g>
          <g transform={`translate(-220,-150) scale(${pop(frame, 60)})`}>
            <path d="M 0,-30 L 70,-6 L 0,18 Z" fill="#E6AE7C" stroke={C.outline} strokeWidth={4} transform="rotate(30)" />
          </g>
        </Panel>
      );
    },
  },
});
