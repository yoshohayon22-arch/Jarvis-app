import React from 'react';
import {C} from '../theme';
import {blink, ease} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {cueFrame} from '../lib/words';
import {Flash, Panel, pop, shots} from '../scenes/common';
import {FAMILY, Hebrew} from './characters';
import {Family, Placed, talk} from './common';
import {Chest, GiftPot, Nut, Pouch, Purse} from './props';
import {Canaan, W4} from './sets';
import {BN, FL, NINE, SPOTS, YK} from './E4S05';
import {Arrow2, Book, Notes, Sign} from './icons';

// ÉPISODE 4 — SCÈNE 9 : le cadeau et l'argent double (43, 11-13).

const CH = {x: 1380, y: FL + 110};
/** Les six présents, avec le mot qui les fait apparaître. */
const GIFTS: Array<{word: string; dx: number; node: React.ReactNode}> = [
  {word: 'baume', dx: -150, node: <GiftPot x={0} y={0} color="#E0A23A" />},
  {word: 'miel', dx: -90, node: <GiftPot x={0} y={0} color="#F2C14E" lid="#C9862A" />},
  {word: 'aromates', dx: -30, node: <Pouch x={0} y={0} color="#7FA83A" />},
  {word: 'lotus', dx: 30, node: <Pouch x={0} y={0} color="#B57AC9" />},
  {word: 'pistaches', dx: 90, node: <Nut x={0} y={-30} kind="pistachio" />},
  {word: 'amandes', dx: 150, node: <Nut x={0} y={-30} kind="almond" />},
];

export const E4S09 = makeScene({
  id: 'E4S09',
  world: W4,
  bg: '#1E0F24',
  steps: [
    {id: 'ya1', kind: 'line', audio: 'e4s09_01_yaakov', tail: 20},
    {id: 'r1', kind: 'rachi', audio: 'e4s09_02_rachi', side: 'right'},
    {id: 'r2', kind: 'rachi', audio: 'e4s09_03_rachi', side: 'right'},
    {id: 'r3', kind: 'rachi', audio: 'e4s09_04_rachi', side: 'right'},
    {id: 'ya2', kind: 'line', audio: 'e4s09_05_yaakov', tail: 16},
    {id: 'r4', kind: 'rachi', audio: 'e4s09_06_rachi', side: 'right'},
    {id: 'ya3', kind: 'line', audio: 'e4s09_07_yaakov', tail: 20},
    {id: 'silence', kind: 'action', frames: 60},
  ],
  camera: (m) =>
    shots(
      [
        [0, 'yaakov'],
        [m.cue('ya1', 'cadeau') - 10, 'yaakov'],
        [m.cue('ya1', 'cadeau') + 10, 'coffre'],
        [m.at('ya2') - 1, 'coffre'],
        [m.at('ya2'), 'yaakov'],
        [m.at('ya3') - 1, 'yaakov'],
        [m.at('ya3'), 'binyamin'],
        [m.at('silence') + 10, 'binyamin'],
        [m.end, 'large'],
      ],
      {
        large: {l: [1200, 1400, 2400], p: [1500, 1500, 1237]},
        yaakov: {l: [1650, 1640, 1300], p: [1780, 1660, 820]},
        coffre: {l: [1450, 1720, 1100], p: [1420, 1720, 720]},
        binyamin: {l: [1850, 1680, 1100], p: [1880, 1690, 720]},
      },
    ),
  render: (c) => {
    const {s} = c;
    const Y2 = c.at('ya2');
    const Y3 = c.at('ya3');
    const open = ease(s, c.cue('ya1', 'cadeau') - 10, c.cue('ya1', 'cadeau') + 10, 0, 1);
    const purses = ease(s, c.cue('ya2', 'double') - 6, c.cue('ya2', 'double') + 10, 0, 1);
    const hand = ease(s, Y3 + 10, Y3 + 40, 0, 1);
    const list: Placed[] = NINE.map((who, i) => {
      const [x, y] = SPOTS[who];
      return {who, x: x - 120, y, s: 0.9, pose: {brow: 'sad', mood: 'worried', lookX: 0.8, eyeOpen: blink(s, i), lookY: 0.2}};
    });
    return (
      <g>
        <Canaan frame={s} time={0.3} dry={0.95} />
        <Family c={c} list={list} />
        <Chest x={CH.x} y={CH.y} s={1.15} open={open} />
        {GIFTS.map((g, i) => {
          const at = c.cue('ya1', g.word);
          const k = pop(s, at);
          return k > 0 ? (
            <g key={g.word} transform={`translate(${CH.x + g.dx * 1.1},${CH.y - 150}) scale(${k * 0.9})`}>
              {g.node}
            </g>
          ) : null;
        })}
        {purses > 0
          ? [-1, 1].map((k) => (
              <g key={k} transform={`translate(${CH.x + 300 + k * 60},${CH.y - 10}) scale(${purses * 0.9})`}>
                <Purse glow={0.4} />
              </g>
            ))
          : null}
        {purses > 0 ? (
          <g transform={`translate(${CH.x + 300},${CH.y - 160}) scale(${pop(s, c.cue('ya2', 'double') + 10)})`}>
            <text textAnchor="middle" fontSize={70} fontWeight={900} fontFamily="Fredoka, sans-serif" fill={C.gold} stroke={C.outline} strokeWidth={5} paintOrder="stroke">
              ×2
            </text>
          </g>
        ) : null}
        <Hebrew x={BN.x - hand * 40} y={BN.y} uid="binyamin" frame={s} dir={-1} look={FAMILY.binyamin} pose={{mood: 'worried', lookX: 0.3, lookY: -0.4 * hand, eyeOpen: blink(s, 41)}} />
        <Hebrew
          x={YK.x}
          y={YK.y}
          uid="yaakov"
          frame={s}
          dir={-1}
          look={FAMILY.yaakov}
          pose={talk(c, ['ya1', 'ya2', 'ya3'], {
            staff: true,
            mood: 'worried',
            brow: s > Y3 ? 'sad' : 'calm',
            lookX: hand > 0.5 ? -0.6 : 0.7,
            lookY: hand > 0.5 ? 0.4 : 0.1,
            tears: s > Y3 + 40 ? 0.7 : 0,
            ...(hand > 0 ? {nearArm: [-40 - hand * 60, -20 - hand * 20] as [number, number]} : {}),
          }, 40)}
        />
      </g>
    );
  },
  overlay: (c) => (
    <>
      <Flash amount={ease(c.s, 0, 14, 1, 0)} color="#1E0F24" />
      <Flash amount={ease(c.s, c.end - 30, c.end, 0, 1)} color="#1E0F24" />
    </>
  ),
  rachiExtra: {
    // « éfo » : chercher où trouver un bon conseil
    r1: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <g transform={`translate(-60,170) scale(${pop(frame, 10) * 0.48})`}>
          <Hebrew x={0} y={0} uid="r1y" frame={frame} look={FAMILY.yaakov} pose={{mood: 'worried', nearArm: [-150, -60], lookY: -0.5, lookX: 0.4}} />
        </g>
        <g transform={`translate(130,-130) scale(${pop(frame, cueFrame('e4s09_02_rachi', 'conseil'))})`}>
          <circle r={70} fill={C.goldLight} stroke={C.outline} strokeWidth={6} />
          <rect x={-24} y={60} width={48} height={30} rx={6} fill="#B8A27A" stroke={C.outline} strokeWidth={5} />
          <circle r={110} fill={C.light} opacity={0.35} />
        </g>
      </Panel>
    ),
    // « le chant du pays » : la récolte que tout le monde vante
    r2: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        {[-1, 0, 1].map((k) => (
          <g key={k} transform={`translate(${k * 160},${150}) scale(${pop(frame, 10 + (k + 1) * 14) * 0.38})`}>
            <Hebrew x={0} y={0} uid={`r2p${k}`} frame={frame} look={k < 0 ? FAMILY.naftali : k > 0 ? FAMILY.acher : FAMILY.gad} pose={{mood: 'smile', mouth: 0.4 + Math.abs(Math.sin(frame * 0.2 + k)) * 0.5, nearArm: [-150, -30], lookY: -0.4}} />
          </g>
        ))}
        <Notes x={0} y={-80} s={1.4} frame={frame} />
        <g transform={`translate(0,-170) scale(${pop(frame, cueFrame('e4s09_03_rachi', 'aromates'))})`}>
          <Pouch x={0} y={0} color="#7FA83A" />
        </g>
      </Panel>
    ),
    // « botnim » : pistaches ou pêches ? Le dictionnaire de Rabbi Makhir
    r3: ({frame, width, height}) => {
      const book = cueFrame('e4s09_04_rachi', 'dictionnaire');
      const peach = cueFrame('e4s09_04_rachi', 'pêches');
      return (
        <Panel frame={frame} width={width} height={height}>
          <g transform={`translate(0,-120) scale(${pop(frame, 10)})`}>
            <Sign x={0} y={0} s={1.1} kind="?" />
          </g>
          <g transform={`translate(0,110) scale(${pop(frame, book) * 0.9})`}>
            <Book x={0} y={0} />
          </g>
          <g transform={`translate(-210,30) scale(${pop(frame, cueFrame('e4s09_04_rachi', 'pistachios'))})`}>
            <Nut x={0} y={0} s={1.4} kind="pistachio" />
          </g>
          <g transform={`translate(210,30) scale(${pop(frame, peach)})`}>
            <Nut x={0} y={0} s={1.4} kind="peach" />
          </g>
        </Panel>
      );
    },
    // « double » : si les prix ont monté ; « erreur » : l'intendant a oublié
    r4: ({frame, width, height}) => {
      const err = cueFrame('e4s09_06_rachi', 'erreur');
      return (
        <Panel frame={frame} width={width} height={height}>
          <g transform={`translate(-170,60) scale(${pop(frame, 10)})`}>
            <Purse x={-40} y={0} s={1.1} />
            <Purse x={40} y={0} s={1.1} glow={0.5} />
            <Arrow2 x1={0} y1={-60} x2={0} y2={-180} color={C.red} />
          </g>
          <g transform={`translate(170,90) scale(${pop(frame, err)})`}>
            <g transform="scale(0.36)">
              <Hebrew x={0} y={0} uid="r4i" frame={frame} look={{coat: '#FFFFFF', stripe: C.gold, beard: 'none', headcloth: '#FFFFFF'}} pose={{mood: 'worried', nearArm: [-160, -80], head: 8}} />
            </g>
            <Sign x={40} y={-220} s={0.7} kind="?" />
          </g>
        </Panel>
      );
    },
  },
});


