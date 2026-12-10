import React from 'react';
import {C} from '../theme';
import {blink, ease} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {cueFrame} from '../lib/words';
import {DivineLight} from '../components/DivineLight';
import {Flash, Panel, pop, shots} from '../scenes/common';
import {ProvisionSack} from '../ep2/common';
import {FAMILY, Hebrew} from './characters';
import {Family, Placed, talk} from './common';
import {Canaan, W4} from './sets';
import {BN, FL, NINE, SPOTS, YK} from './E4S05';
import {Arrow2, Heart, Sign} from './icons';

// ÉPISODE 4 — SCÈNE 8 : la garantie de Yehouda (43, 8-10).

const YE = {x: YK.x - 230, y: YK.y + 30};

export const E4S08 = makeScene({
  id: 'E4S08',
  world: W4,
  bg: '#1E0F24',
  steps: [
    {id: 'approche', kind: 'action', frames: 50},
    {id: 'ye1', kind: 'line', audio: 'e4s08_01_yehouda', tail: 16},
    {id: 'r1', kind: 'rachi', audio: 'e4s08_02_rachi', side: 'left'},
    {id: 'r2', kind: 'rachi', audio: 'e4s08_03_rachi', side: 'left'},
    {id: 'ye2', kind: 'line', audio: 'e4s08_04_yehouda', tail: 16},
    {id: 'r3', kind: 'rachi', audio: 'e4s08_05_rachi', side: 'left'},
    {id: 'ye3', kind: 'line', audio: 'e4s08_06_yehouda', tail: 14},
    {id: 'r4', kind: 'rachi', audio: 'e4s08_07_rachi', side: 'left'},
    {id: 'fin', kind: 'action', frames: 30},
  ],
  camera: (m) =>
    shots(
      [
        [0, 'large'],
        [m.at('ye1') - 20, 'duo'],
        [m.at('ye2') + 20, 'duo'],
        [m.at('ye2') + 50, 'mains'],
        [m.at('ye3') - 1, 'mains'],
        [m.at('ye3'), 'duo'],
        [m.end, 'duo'],
      ],
      {
        large: {l: [1300, 1400, 2400], p: [1500, 1500, 1237]},
        duo: {l: [1650, 1650, 1200], p: [1650, 1670, 760]},
        mains: {l: [1640, 1700, 950], p: [1640, 1700, 640]},
      },
    ),
  render: (c) => {
    const {s} = c;
    const app = ease(s, 0, 45, 0, 1);
    const Y2 = c.at('ye2');
    const kneel = ease(s, Y2 - 10, Y2 + 20, 0, 1);
    const ray = c.cue('ye1', 'vivrons');
    const light = ease(s, ray - 6, ray + 30, 0, 0.8) * ease(s, ray + 90, ray + 150, 1, 0.35);
    const list: Placed[] = NINE.filter((w) => w !== 'yehouda').map((who, i) => {
      const [x, y] = SPOTS[who];
      return {who, x: x - 100, y, s: 0.9, pose: {brow: 'sad', mood: 'worried', lookX: 0.8, eyeOpen: blink(s, i)}};
    });
    return (
      <g>
        <Canaan frame={s} time={0.2} dry={0.95} />
        <DivineLight x={YK.x - 100} floorY={FL + 60} amount={light} frame={s} layer="back" />
        <Family c={c} list={list} />
        <Hebrew x={BN.x} y={BN.y} uid="binyamin" frame={s} dir={-1} look={FAMILY.binyamin} pose={{mood: 'worried', lookX: 0.4, eyeOpen: blink(s, 41)}} />
        <Hebrew
          x={YK.x}
          y={YK.y}
          uid="yaakov"
          frame={s}
          dir={-1}
          look={FAMILY.yaakov}
          pose={{staff: kneel < 0.5, mood: 'worried', brow: 'sad', lookX: 0.7, lookY: kneel * 0.6, eyeOpen: blink(s, 40), nearArm: kneel > 0.5 ? [30, -40] : [4, 6], tears: s > c.at('ye2') + 60 ? 0.6 : 0}}
        />
        <Hebrew
          x={YE.x - (1 - app) * 500}
          y={YE.y}
          uid="yehouda"
          frame={s}
          look={FAMILY.yehouda}
          pose={talk(c, ['ye1', 'ye2', 'ye3'], {
            walk: s < 45 ? 1 : 0,
            walkPhase: s * 0.3,
            kneel,
            brow: c.speaking('ye3') ? 'hard' : 'sad',
            mood: 'worried',
            lookX: 0.6,
            lookY: -0.5 * kneel,
            ...(kneel > 0.5 ? {nearArm: [-80, -10] as [number, number], farArm: [-70, -10] as [number, number]} : {}),
            ...(c.speaking('ye2') ? {nearArm: [-160 + kneel * 80, -20] as [number, number]} : {}),
          }, 3)}
        />
        <DivineLight x={YK.x - 100} floorY={FL + 60} amount={light} frame={s} layer="front" />
      </g>
    );
  },
  overlay: (c) => (
    <>
      <Flash amount={ease(c.s, 0, 14, 1, 0)} color="#1E0F24" />
    </>
  ),
  rachiExtra: {
    // « nous vivrons » : prophétie — l'esprit de Yaakov revivra
    r1: ({frame, width, height}) => {
      const rev = cueFrame('e4s08_02_rachi', 'revint');
      const life = ease(frame, rev - 20, rev + 30, 0, 1);
      return (
        <Panel frame={frame} width={width} height={height}>
          <circle cx={0} cy={-40} r={180 * life} fill={C.light} opacity={0.6 * life} />
          <g transform={`translate(0,170) scale(${pop(frame, 10) * 0.5})`} style={{filter: `grayscale(${1 - life})`}}>
            <Hebrew x={0} y={0} uid="r1y" frame={frame} look={FAMILY.yaakov} pose={{mood: life > 0.5 ? 'smile' : 'worried', brow: life > 0.5 ? 'calm' : 'sad', lookY: -0.4 * life, nearArm: life > 0.5 ? [-140, -20] : [4, 6]}} />
          </g>
          {life > 0.5 ? <Heart x={150} y={-150} s={pop(frame, rev + 20)} /> : null}
        </Panel>
      );
    },
    // doute (Binyamin) contre certitude (la faim pour tous)
    r2: ({frame, width, height}) => {
      const sure = cueFrame('e4s08_03_rachi', 'sûr');
      return (
        <Panel frame={frame} width={width} height={height}>
          <g transform={`translate(-170,120) scale(${pop(frame, cueFrame('e4s08_03_rachi', 'Binyamin'))})`}>
            <g transform="scale(0.4)">
              <Hebrew x={0} y={0} uid="r2b" frame={frame} look={FAMILY.binyamin} pose={{mood: 'worried'}} />
            </g>
            <Sign x={0} y={-230} s={0.8} kind="?" />
          </g>
          <g transform={`translate(150,120) scale(${pop(frame, sure)})`}>
            {[-1, 0, 1].map((k) => (
              <g key={k} transform={`translate(${k * 70},${k === 0 ? 10 : 0}) scale(0.32)`}>
                <Hebrew x={0} y={0} uid={`r2f${k}`} frame={frame} look={k < 0 ? FAMILY.reouven : k > 0 ? FAMILY.levi : FAMILY.gad} pose={{mood: 'worried', brow: 'sad'}} />
              </g>
            ))}
            <g transform="translate(0,40) scale(1,0.4)">
              <ProvisionSack x={0} y={0} s={0.8} />
            </g>
            <Sign x={0} y={-230} s={0.8} kind="!" />
          </g>
          <g opacity={ease(frame, sure + 60, sure + 80, 0, 1)}>
            <Arrow2 x1={-60} y1={-180} x2={60} y2={-180} />
          </g>
        </Panel>
      );
    },
    // « devant toi » : vivant ; « pour toujours » : même dans le monde à venir
    r3: ({frame, width, height}) => {
      const w = cueFrame('e4s08_05_rachi', 'monde');
      return (
        <Panel frame={frame} width={width} height={height}>
          <g transform={`translate(-150,160) scale(${pop(frame, 10) * 0.42})`}>
            <Hebrew x={0} y={0} uid="r3y" frame={frame} look={FAMILY.yaakov} pose={{mood: 'smile', nearArm: [-60, -30]}} />
          </g>
          <g transform={`translate(-20,170) scale(${pop(frame, cueFrame('e4s08_05_rachi', 'vivant')) * 0.34})`}>
            <Hebrew x={0} y={0} uid="r3b" frame={frame} dir={-1} look={FAMILY.binyamin} pose={{mood: 'smile'}} />
          </g>
          <g transform={`translate(170,-20) scale(${pop(frame, w)})`}>
            <circle r={80} fill="#BFE3FF" stroke={C.outline} strokeWidth={6} />
            <circle r={110} fill="none" stroke={C.gold} strokeWidth={10} opacity={0.7} />
            {[0, 1, 2, 3, 4].map((k) => (
              <circle key={k} cx={Math.cos(frame * 0.03 + k * 1.26) * 140} cy={Math.sin(frame * 0.03 + k * 1.26) * 140} r={9} fill={C.goldLight} />
            ))}
          </g>
        </Panel>
      );
    },
    // deux allers-retours déjà, et Chimon serait revenu
    r4: ({frame, width, height}) => {
      const loop = ease(frame, 10, 140, 0, 2);
      const a = loop * Math.PI * 2;
      return (
        <Panel frame={frame} width={width} height={height}>
          <ellipse rx={220} ry={110} fill="none" stroke="#B8A27A" strokeWidth={12} strokeDasharray="24 18" />
          <g transform={`translate(${Math.cos(a + Math.PI) * 220},${Math.sin(a + Math.PI) * 110}) scale(0.28)`}>
            <Hebrew x={0} y={40} uid="r4w" frame={frame} dir={Math.sin(a + Math.PI) < 0 ? 1 : -1} look={FAMILY.yehouda} pose={{walk: 1, walkPhase: frame * 0.3}} />
          </g>
          <g transform={`translate(0,${-10}) scale(${pop(frame, cueFrame('e4s08_07_rachi', 'Chimon'))})`}>
            <g transform="translate(0,70) scale(0.36)">
              <Hebrew x={0} y={0} uid="r4c" frame={frame} look={FAMILY.chimon} pose={{mood: 'smile', nearArm: [-140, -20]}} />
            </g>
          </g>
        </Panel>
      );
    },
  },
});
