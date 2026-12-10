import React from 'react';
import {C, STROKE} from '../theme';
import {blink, ease} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {Flash, Panel, Tag, pop, shots} from '../scenes/common';
import {FAMILY, Hebrew, Member} from './characters';
import {Family, Placed, talk} from './common';
import {Donkey, Purse} from './props';
import {Canaan, W4} from './sets';
import {ProvisionSack} from '../ep2/common';

// ÉPISODE 4 — SCÈNE 5 : le récit à Yaakov (42, 29-35).

export const FL = W4.floor;
export const YK = {x: 1760, y: FL + 40};
export const BN = {x: 2010, y: FL + 70};
export const NINE: Member[] = ['reouven', 'levi', 'yehouda', 'issachar', 'zevouloun', 'dan', 'naftali', 'gad', 'acher'];
/** Places des neuf frères devant la tente (face à Yaakov). */
export const SPOTS: Record<string, [number, number]> = {
  issachar: [260, FL + 10],
  zevouloun: [450, FL + 10],
  dan: [640, FL + 10],
  naftali: [830, FL + 10],
  gad: [1020, FL + 10],
  acher: [360, FL + 130],
  levi: [560, FL + 130],
  reouven: [1060, FL + 150],
  yehouda: [1290, FL + 140],
};

export const E4S05 = makeScene({
  id: 'E4S05',
  world: W4,
  bg: '#1E0F24',
  steps: [
    {id: 'arrivee', kind: 'action', frames: 150},
    {id: 'ye', kind: 'line', audio: 'e4s05_01_yehouda', tail: 10},
    {id: 'ro', kind: 'line', audio: 'e4s05_02_reouven', tail: 10},
    {id: 'r1', kind: 'rachi', audio: 'e4s05_03_rachi', side: 'left'},
    {id: 'vident', kind: 'action', frames: 90},
    {id: 'r2', kind: 'rachi', audio: 'e4s05_04_rachi', side: 'left'},
    {id: 'n1', kind: 'line', audio: 'e4s05_05_narrateur', tail: 40},
  ],
  camera: (m) =>
    shots(
      [
        [0, 'large'],
        [m.at('arrivee') + 70, 'large'],
        [m.at('arrivee') + 90, 'yaakov'],
        [m.at('ye') - 1, 'yaakov'],
        [m.at('ye'), 'yehouda'],
        [m.at('ro') - 1, 'yehouda'],
        [m.at('ro'), 'reouven'],
        [m.at('vident') - 1, 'reouven'],
        [m.at('vident'), 'sacs'],
        [m.at('vident') + 60, 'sacs'],
        [m.at('vident') + 75, 'yaakov'],
        [m.at('n1') + 10, 'yaakov'],
        [m.end, 'large'],
      ],
      {
        large: {l: [1200, 1450, 2400], p: [1150, 1500, 1237]},
        yaakov: {l: [1700, 1620, 1300], p: [1820, 1640, 800]},
        yehouda: {l: [1450, 1640, 1500], p: [1420, 1660, 900]},
        reouven: {l: [1250, 1650, 1500], p: [1200, 1670, 900]},
        sacs: {l: [900, 1700, 1800], p: [800, 1700, 1100]},
      },
    ),
  render: (c) => {
    const {s} = c;
    const V = c.at('vident');
    const arrive = ease(s, 0, 100, 0, 1, (t) => 1 - Math.pow(1 - t, 2));
    const walking = s < 100;
    const count = Math.floor(ease(s, 100, 150, 0, 9.99, (t) => t));
    const sadden = s > 140;
    const empty = ease(s, V + 10, V + 40, 0, 1);
    const pale = ease(s, V + 50, V + 80, 0, 1);
    const list: Placed[] = NINE.map((who, i) => {
      const [x, y] = SPOTS[who];
      return {
        who,
        x: x - (1 - arrive) * 1500,
        y,
        s: 0.95,
        pose: talk(c, who === 'yehouda' ? ['ye'] : who === 'reouven' ? ['ro'] : [], {
          walk: walking ? 1 : 0,
          walkPhase: s * 0.28 + i,
          brow: s > V + 40 ? 'fear' : 'sad',
          mood: 'worried',
          lookX: 0.8,
          lookY: s > V + 30 ? 0.6 : -0.1,
          eyeOpen: blink(s, i),
          kneel: empty > 0 && i % 3 === 0 ? 0.6 : 0,
          shake: s > V + 40 ? 1 : 0,
        }, i),
      };
    });
    return (
      <g>
        <Canaan frame={s} time={0.75} dry={0.6} />
        <Donkey x={-200 + arrive * 300} y={FL + 60} scale={0.85} frame={s} walk={walking ? 1 : 0} phase={s * 0.25} />
        {/* sacs vidés : une bourse tombe de chaque sac */}
        {empty > 0
          ? NINE.map((who, i) => {
              const [x, y] = SPOTS[who];
              const fall = ease(s, V + 20 + i * 3, V + 40 + i * 3, 0, 1);
              return (
                <g key={who}>
                  <ProvisionSack x={x + 90} y={y + 30} s={0.7} />
                  <Purse x={x + 150} y={y - 20 + fall * 50} s={0.7} glow={pale} />
                </g>
              );
            })
          : null}
        <Family c={c} list={list} />
        <Hebrew
          x={YK.x}
          y={YK.y}
          uid="yaakov"
          frame={s}
          dir={-1}
          look={FAMILY.yaakov}
          pose={{
            staff: true,
            mood: sadden ? 'worried' : 'smile',
            brow: pale > 0.3 ? 'fear' : sadden ? 'sad' : 'calm',
            lookX: 0.7,
            lookY: 0.1,
            eyeOpen: blink(s, 40),
            nearArm: s > 100 && s < 150 ? [-40, -50] : [4, 6],
            shake: pale,
          }}
        />
        <Hebrew x={BN.x} y={BN.y} uid="binyamin" frame={s} dir={-1} look={FAMILY.binyamin} pose={{mood: sadden ? 'worried' : 'smile', lookX: 0.7, eyeOpen: blink(s, 41), brow: pale > 0.3 ? 'fear' : 'calm'}} />
        {/* Yaakov compte ses fils : neuf points dorés */}
        {s > 100 && s < 175
          ? NINE.map((who, i) => {
              const [x, y] = SPOTS[who];
              return i < count ? <circle key={who} cx={x + 10} cy={y - 500} r={20} fill={C.gold} stroke={C.outline} strokeWidth={STROKE * 0.8} opacity={ease(s, 160, 175, 1, 0)} /> : null;
            })
          : null}
      </g>
    );
  },
  overlay: (c) => (
    <>
      <Flash amount={ease(c.s, 0, 14, 1, 0)} color="#1E0F24" />
      <Tag c={c} text="Yaakov" wx={YK.x - 10} wy={YK.y - 520} at={40} duration={70} />
      <Tag c={c} text="Binyamin" wx={BN.x - 10} wy={BN.y - 470} at={70} duration={70} />
      <Tag c={c} text="Yehouda" wx={SPOTS.yehouda[0] + 10} wy={SPOTS.yehouda[1] - 510} at={c.at('ye') + 10} duration={70} />
    </>
  ),
  rachiExtra: {
    // « circuler » : les marchands qui vont et viennent avec leurs marchandises
    r1: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <circle r={150} fill="none" stroke={C.sandDark} strokeWidth={10} strokeDasharray="20 16" />
        {[0, 1, 2].map((k) => {
          const a = frame * 0.02 + (k * Math.PI * 2) / 3;
          return (
            <g key={k} transform={`translate(${Math.cos(a) * 150},${Math.sin(a) * 150 + 60}) scale(0.32)`}>
              <Donkey x={0} y={0} frame={frame} walk={1} phase={frame * 0.3} dir={Math.sin(a) > 0 ? -1 : 1} />
            </g>
          );
        })}
        <g transform={`translate(0,0) scale(${pop(frame, 30)})`}>
          <ProvisionSack x={0} y={10} s={0.9} />
        </g>
      </Panel>
    ),
    // « tseror kaspo » : la bourse nouée
    r2: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <g transform={`translate(0,30) scale(${pop(frame, 20) * 2.6})`}>
          <Purse glow={0.6} />
        </g>
      </Panel>
    ),
  },
});
