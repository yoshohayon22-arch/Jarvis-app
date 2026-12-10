import React from 'react';
import {C, STROKE} from '../theme';
import {blink, ease} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {Flash, Panel, pop, shots} from '../scenes/common';
import {FAMILY, Hebrew} from './characters';
import {Family, Placed, talk} from './common';
import {Canaan, W4} from './sets';
import {BN, NINE, SPOTS, YK} from './E4S05';

// ÉPISODE 4 — SCÈNE 6 : « Vous m'arrachez mes enfants » (42, 36-38).

/** Cadre vide (l'enfant qui manque). */
export const EmptyFrame: React.FC<{x: number; y: number; s?: number; children?: React.ReactNode; faded?: boolean}> = ({x, y, s = 1, children, faded = false}) => (
  <g transform={`translate(${x},${y}) scale(${s})`}>
    <rect x={-70} y={-90} width={140} height={180} rx={20} fill={faded ? '#D8CFC0' : '#FBF3E0'} stroke={C.outline} strokeWidth={STROKE} />
    <rect x={-58} y={-78} width={116} height={156} rx={14} fill="none" stroke={C.gold} strokeWidth={6} />
    <g opacity={faded ? 0.35 : 1}>{children}</g>
  </g>
);

export const E4S06 = makeScene({
  id: 'E4S06',
  world: W4,
  bg: '#1E0F24',
  steps: [
    {id: 'serre', kind: 'action', frames: 50},
    {id: 'ya1', kind: 'line', audio: 'e4s06_01_yaakov', tail: 16},
    {id: 'r1', kind: 'rachi', audio: 'e4s06_02_rachi', side: 'left'},
    {id: 'avance', kind: 'action', frames: 30},
    {id: 'ro', kind: 'line', audio: 'e4s06_03_reouven', tail: 10},
    {id: 'regard', kind: 'action', frames: 60},
    {id: 'ya2', kind: 'line', audio: 'e4s06_04_yaakov', tail: 20},
    {id: 'r2', kind: 'rachi', audio: 'e4s06_05_rachi', side: 'left'},
    {id: 'fin', kind: 'action', frames: 40},
  ],
  camera: (m) =>
    shots(
      [
        [0, 'large'],
        [m.at('ya1') - 10, 'yaakov'],
        [m.at('avance') - 1, 'yaakov'],
        [m.at('avance'), 'deux'],
        [m.at('regard') + 20, 'deux'],
        [m.at('regard') + 50, 'yaakovPres'],
        [m.end - 50, 'yaakovPres'],
        [m.end, 'large'],
      ],
      {
        large: {l: [1200, 1450, 2400], p: [1300, 1500, 1237]},
        yaakov: {l: [1780, 1640, 1300], p: [1850, 1650, 800]},
        deux: {l: [1500, 1640, 1500], p: [1550, 1660, 950]},
        yaakovPres: {l: [1820, 1660, 1000], p: [1840, 1680, 640]},
      },
    ),
  render: (c) => {
    const {s} = c;
    const A = c.at('avance');
    const G = c.at('regard');
    const step = ease(s, A, A + 25, 0, 1);
    const hug = ease(s, 0, 30, 0, 1);
    const shakeHead = s > G + 10 && s < G + 55 ? Math.sin((s - G) * 0.4) * 8 : 0;
    const crying = s > c.at('ya1') - 10;
    const list: Placed[] = NINE.map((who, i) => {
      const [x, y] = SPOTS[who];
      const isR = who === 'reouven';
      return {
        who,
        x: isR ? x + step * 260 : x,
        y: isR ? y + step * 20 : y,
        s: 0.95,
        pose: talk(c, isR ? ['ro'] : [], {
          walk: isR && s > A && s < A + 25 ? 1 : 0,
          walkPhase: s * 0.3,
          brow: 'sad',
          mood: 'worried',
          head: isR ? 0 : 10,
          lookX: 0.8,
          lookY: isR ? -0.1 : 0.5,
          eyeOpen: blink(s, i) * 0.85,
          ...(isR && c.speaking('ro') ? {nearArm: [-70, -40] as [number, number]} : {}),
        }, i),
      };
    });
    return (
      <g>
        <Canaan frame={s} time={1} dry={0.65} />
        <Family c={c} list={list} />
        <Hebrew x={YK.x + 120 * hug} y={BN.y + 10} uid="binyamin" frame={s} dir={-1} look={FAMILY.binyamin} pose={{mood: 'worried', brow: 'sad', lookX: -0.5, lookY: -0.4, eyeOpen: blink(s, 41), head: -6}} />
        <Hebrew
          x={YK.x + 40 * hug}
          y={YK.y}
          uid="yaakov"
          frame={s}
          dir={-1}
          look={FAMILY.yaakov}
          pose={talk(c, ['ya1', 'ya2'], {
            staff: true,
            mood: 'worried',
            brow: 'sad',
            tears: crying ? 1 : 0,
            head: shakeHead + 4,
            lookX: 0.7,
            lookY: 0.2,
            nearArm: [40, -70],
            eyeOpen: crying ? 0.7 : blink(s, 40),
          }, 40)}
        />
      </g>
    );
  },
  overlay: (c) => (
    <>
      <Flash amount={ease(c.s, 0, 14, 1, 0)} color="#1E0F24" />
    </>
  ),
  rachiExtra: {
    // Yaakov soupçonne ses fils ; « chakoul » : celui qui perd ses enfants
    r1: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <g transform={`translate(-170,0) scale(${pop(frame, 20)})`}>
          <EmptyFrame x={0} y={0} s={0.9} faded>
            <g transform="translate(0,70) scale(0.3)">
              <Hebrew x={0} y={0} uid="s1-y" frame={frame} look={{coat: '#E9E4DA', stripe: '#D2492E', beard: 'none'}} />
            </g>
          </EmptyFrame>
        </g>
        <g transform={`translate(0,0) scale(${pop(frame, 60)})`}>
          <EmptyFrame x={0} y={0} s={0.9} faded={frame > 160}>
            <g transform="translate(0,70) scale(0.3)">
              <Hebrew x={0} y={0} uid="s1-c" frame={frame} look={FAMILY.chimon} />
            </g>
          </EmptyFrame>
        </g>
        <g transform={`translate(170,0) scale(${pop(frame, 100)})`}>
          <EmptyFrame x={0} y={0} s={0.9}>
            <g transform="translate(0,70) scale(0.3)">
              <Hebrew x={0} y={0} uid="s1-b" frame={frame} look={FAMILY.binyamin} pose={{mood: 'worried'}} />
            </g>
          </EmptyFrame>
        </g>
      </Panel>
    ),
    // « ses enfants, ce sont aussi les miens » : Yaakov serre ses petits-enfants
    r2: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <g transform={`translate(-40,200) scale(${pop(frame, 20) * 0.5})`}>
          <Hebrew x={0} y={0} uid="s2-y" frame={frame} look={FAMILY.yaakov} pose={{mood: 'smile', nearArm: [-60, -30], farArm: [60, -20], lookY: 0.5}} />
        </g>
        {[-1, 1].map((k) => (
          <g key={k} transform={`translate(${-40 + k * 120},200) scale(${pop(frame, 120 + k * 20) * 0.3})`}>
            <Hebrew x={0} y={0} uid={`s2-k${k}`} frame={frame} dir={k > 0 ? -1 : 1} look={{coat: k > 0 ? '#F2C14E' : '#5DA9E9', stripe: '#FBF3E0', beard: 'none', skin: '#E6AE7C'}} pose={{mood: 'smile', lookY: -0.6}} />
          </g>
        ))}
        <g transform={`translate(-40,-150) scale(${pop(frame, 200)})`}>
          <path d="M 0,40 C -60,0 -50,-50 -20,-50 C 0,-50 0,-30 0,-20 C 0,-30 0,-50 20,-50 C 50,-50 60,0 0,40 Z" fill={C.red} stroke={C.outline} strokeWidth={STROKE * 0.8} />
        </g>
      </Panel>
    ),
  },
});
