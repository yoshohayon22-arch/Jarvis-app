import React from 'react';
import {C} from '../theme';
import {blink, ease} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {cueFrame} from '../lib/words';
import {DivineLight} from '../components/DivineLight';
import {Flash, Panel, pop, shots} from '../scenes/common';
import {FAMILY, Hebrew} from './characters';
import {Family, Placed, talk} from './common';
import {Chest, GiftPot, Purse, Rope} from './props';
import {Canaan, W4} from './sets';
import {BN, FL, NINE, SPOTS, YK} from './E4S05';
import {EmptyFrame} from './E4S06';
import {BarsIcon} from './E4S01';
import {Heart, Sign, Vignette} from './icons';

// ÉPISODE 4 — SCÈNE 10 : la prière de Yaakov (43, 14).

const A = 'e4s10_04_rachi';
/** Les souffrances de Yaakov, une carte par mot. */
const PAINS: Array<{word: string; label: string; draw: (f: number) => React.ReactNode}> = [
  {word: 'Lavane', label: 'Lavane', draw: (f) => <Hebrew x={0} y={30} scale={0.2} uid="pv-l" frame={f} look={{coat: '#6E6E6E', stripe: '#B0A890', beard: 'full', headcloth: '#9A8C7C'}} pose={{brow: 'hard'}} />},
  {word: 'Ésav', label: 'Ésav', draw: (f) => <Hebrew x={0} y={30} scale={0.2} uid="pv-e" frame={f} look={{coat: '#B23A2A', stripe: '#7A2A1E', beard: 'full', hair: '#B23A2A', beardColor: '#B23A2A'}} pose={{brow: 'hard'}} />},
  {word: "Ra'hel", label: "Ra'hel", draw: () => (
    <g>
      <path d="M -26,30 L -20,-40 Q 0,-56 20,-40 L 26,30 Z" fill="#B8A27A" stroke={C.outline} strokeWidth={4} />
      <path d="M -50,30 L 50,30" stroke={C.outline} strokeWidth={4} />
    </g>
  )},
  {word: 'Dina', label: 'Dina', draw: () => (
    <g>
      <path d="M -40,30 L -20,-30 L 20,-30 L 40,30 Z" fill="#7A5A3A" stroke={C.outline} strokeWidth={4} />
      <path d="M -10,30 L -6,-10 L 6,-10 L 10,30 Z" fill="#2A1A12" />
    </g>
  )},
  {word: 'Yossef', label: 'Yossef', draw: () => (
    <g>
      <path d="M -36,-30 L 36,-30 L 30,34 L -30,34 Z" fill="#F2C14E" stroke={C.outline} strokeWidth={4} />
      {[-18, 0, 18].map((sx, i) => <path key={sx} d={`M ${sx},-30 L ${sx},34`} stroke={['#D2492E', '#3E7FB0', '#7FA83A'][i]} strokeWidth={8} />)}
    </g>
  )},
  {word: 'Chimon', label: 'Chimon', draw: () => <BarsIcon x={0} y={0} s={0.5} />},
  {word: 'Binyamin', label: 'Binyamin', draw: (f) => <Hebrew x={0} y={30} scale={0.2} uid="pv-b" frame={f} look={FAMILY.binyamin} pose={{mood: 'worried'}} />},
];

export const E4S10 = makeScene({
  id: 'E4S10',
  world: W4,
  bg: '#1E0F24',
  steps: [
    {id: 'leve', kind: 'action', frames: 40},
    {id: 'ya1', kind: 'line', audio: 'e4s10_01_yaakov', tail: 20},
    {id: 'r1', kind: 'rachi', audio: 'e4s10_02_rachi', side: 'right'},
    {id: 'r2', kind: 'rachi', audio: 'e4s10_03_rachi', side: 'right'},
    {id: 'r3', kind: 'rachi', audio: 'e4s10_04_rachi', side: 'right'},
    {id: 'r4', kind: 'rachi', audio: 'e4s10_05_rachi', side: 'right'},
    {id: 'ya2', kind: 'line', audio: 'e4s10_06_yaakov', tail: 40},
    {id: 'r5', kind: 'rachi', audio: 'e4s10_07_rachi', side: 'right'},
    {id: 'fin', kind: 'action', frames: 40},
  ],
  camera: (m) =>
    shots(
      [
        [0, 'large'],
        [m.at('ya1') - 10, 'yaakov'],
        [m.at('ya2') - 1, 'yaakov'],
        [m.at('ya2') + 20, 'pres'],
        [m.end - 30, 'pres'],
        [m.end, 'yaakov'],
      ],
      {
        large: {l: [1300, 1300, 2400], p: [1600, 1450, 1237]},
        yaakov: {l: [1650, 1550, 1400], p: [1760, 1600, 860]},
        pres: {l: [1760, 1600, 1000], p: [1780, 1620, 650]},
      },
    ),
  render: (c) => {
    const {s} = c;
    const lift = ease(s, 10, 40, 0, 1);
    const Y2 = c.at('ya2');
    const lower = ease(s, Y2 - 10, Y2 + 20, 0, 1);
    const hands = lift * (1 - lower);
    const light = ease(s, 20, 70, 0, 0.75) * ease(s, Y2, Y2 + 40, 1, 0.4);
    const list: Placed[] = NINE.map((who, i) => {
      const [x, y] = SPOTS[who];
      return {who, x: x - 120, y, s: 0.9, pose: {brow: 'sad', mood: 'worried', lookX: 0.8, lookY: -0.3 * hands, eyeOpen: blink(s, i) * (hands > 0.5 ? 0.3 : 1)}};
    });
    return (
      <g>
        <Canaan frame={s} time={0.6} dry={0.95} />
        <DivineLight x={YK.x - 40} floorY={FL + 60} amount={light} frame={s} layer="back" />
        <Family c={c} list={list} />
        <Chest x={1380} y={FL + 110} s={1.0} open={1} />
        <GiftPot x={1330} y={FL - 10} s={0.7} color="#F2C14E" />
        <GiftPot x={1420} y={FL - 10} s={0.7} color="#E0A23A" />
        <Purse x={1250} y={FL + 120} s={0.8} />
        <Hebrew x={BN.x} y={BN.y} uid="binyamin" frame={s} dir={-1} look={FAMILY.binyamin} pose={{mood: 'worried', lookX: 0.2, lookY: -0.4, eyeOpen: blink(s, 41) * (hands > 0.5 ? 0.3 : 1)}} />
        <Hebrew
          x={YK.x}
          y={YK.y}
          uid="yaakov"
          frame={s}
          dir={-1}
          look={FAMILY.yaakov}
          pose={talk(c, ['ya1', 'ya2'], {
            mood: 'worried',
            brow: 'sad',
            lookX: hands > 0.5 ? 0.1 : 0.7,
            lookY: hands > 0.5 ? -0.8 : 0.3,
            head: -8 * hands + 10 * lower,
            nearArm: [4 - hands * 160, 6 - hands * 30],
            farArm: [-6 - hands * 150, -8 - hands * 30],
            tears: s > Y2 ? 1 : 0,
            eyeOpen: s > Y2 ? 0.6 : blink(s, 40),
          }, 40)}
        />
        <DivineLight x={YK.x - 40} floorY={FL + 60} amount={light} frame={s} layer="front" />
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
    // tout est prêt… il ne manque qu'une prière
    r1: ({frame, width, height}) => {
      const pr = cueFrame('e4s10_02_rachi', 'prière');
      return (
        <Panel frame={frame} width={width} height={height}>
          <g transform={`translate(-150,40) scale(${pop(frame, 10) * 0.8})`}>
            <Chest x={0} y={60} open={1} />
            <GiftPot x={-40} y={-50} s={0.7} color="#F2C14E" />
            <Purse x={50} y={-40} s={0.8} />
          </g>
          <g transform={`scale(${pop(frame, 50)})`}>
            <Sign x={-150} y={-170} s={0.7} kind="ok" />
          </g>
          <g transform={`translate(150,150) scale(${pop(frame, pr) * 0.42})`}>
            <Hebrew x={0} y={0} uid="r1y" frame={frame} dir={-1} look={FAMILY.yaakov} pose={{nearArm: [-150, -30], farArm: [-140, -30], lookY: -0.8, eyeOpen: 0.3}} />
          </g>
          <circle cx={150} cy={-160} r={70 * pop(frame, pr + 10)} fill={C.light} opacity={0.6} />
        </Panel>
      );
    },
    // Chadaï : assez de miséricorde, assez de puissance
    r2: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <circle cx={0} cy={-200} r={90} fill={C.light} opacity={0.5} />
        <g transform={`translate(0,-190) scale(${pop(frame, 10)})`}>
          <text y={24} textAnchor="middle" fontSize={80} fontWeight={900} fontFamily="Fredoka, sans-serif" fill={C.goldDark} stroke={C.outline} strokeWidth={4} paintOrder="stroke">daï</text>
        </g>
        <g transform={`translate(-130,30) scale(${pop(frame, cueFrame('e4s10_03_rachi', 'miséricorde')) * 1.6})`}>
          <Heart x={0} y={0} />
        </g>
        <g transform={`translate(130,30) scale(${pop(frame, cueFrame('e4s10_03_rachi', 'puissance'))})`}>
          <circle r={80} fill={C.goldLight} stroke={C.outline} strokeWidth={6} />
          <path d="M -20,40 L 0,-50 L 20,40 M -40,-10 L 0,-50 L 40,-10" fill="none" stroke={C.outline} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </Panel>
    ),
    // « assez ! » : les souffrances de Yaakov, depuis sa jeunesse
    r3: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <g opacity={ease(frame, cueFrame(A, 'Lavane') - 20, cueFrame(A, 'Lavane'), 1, 0)} transform={`scale(${pop(frame, 10)})`}>
          <circle r={130} fill="#6FB3E0" stroke={C.outline} strokeWidth={8} />
          <path d="M -90,-40 Q -40,-80 0,-40 Q 40,0 90,-30 L 100,30 Q 40,60 -10,30 Q -60,10 -100,40 Z" fill="#7FA83A" stroke={C.outline} strokeWidth={5} />
          <g transform={`scale(${pop(frame, cueFrame(A, 'Assez'))})`}>
            <circle cx={150} cy={-140} r={60} fill={C.goldLight} stroke={C.outline} strokeWidth={6} />
            <path d="M 120,-140 L 180,-140" stroke={C.outline} strokeWidth={14} strokeLinecap="round" />
          </g>
        </g>
        {PAINS.map((p, i) => {
          const at = cueFrame(A, p.word, p.word === 'Yossef' || p.word === 'Binyamin' ? 0 : 0);
          const col = i % 4;
          const row = Math.floor(i / 4);
          const k = pop(frame, at);
          return k > 0 ? (
            <g key={p.word} transform={`translate(${-210 + col * 140 + row * 70},${-90 + row * 190}) scale(${k * 0.85})`}>
              <Vignette x={0} y={0} label={p.label}>
                {p.draw(frame)}
              </Vignette>
            </g>
          ) : null;
        })}
      </Panel>
    ),
    // « votre frère » : Chimon libéré ; « l'autre » : Yossef, sans que Yaakov le sache
    r4: ({frame, width, height}) => {
      const other = cueFrame('e4s10_05_rachi', 'Yossef');
      const open = ease(frame, cueFrame('e4s10_05_rachi', 'libère') - 5, cueFrame('e4s10_05_rachi', 'libère') + 20, 0, 1);
      return (
        <Panel frame={frame} width={width} height={height}>
          <g transform={`translate(-150,40) scale(${pop(frame, 10)})`}>
            <g transform="translate(0,120) scale(0.38)">
              <Hebrew x={0} y={0} uid="r4c" frame={frame} look={FAMILY.chimon} pose={{mood: open > 0.5 ? 'smile' : 'worried', nearArm: open > 0.5 ? [-150, -20] : [4, 6]}} />
            </g>
            {open < 1 ? (
              <g opacity={1 - open}>
                <BarsIcon x={0} y={20} s={1.1} />
              </g>
            ) : null}
            {open < 0.5 ? <Rope x={0} y={40} w={80} /> : null}
          </g>
          <g transform={`translate(160,40) scale(${pop(frame, other)})`}>
            <EmptyFrame x={0} y={0} s={1.2} faded>
              <g transform="translate(0,70) scale(0.3)">
                <Hebrew x={0} y={0} uid="r4y" frame={frame} look={{coat: '#E9E4DA', stripe: '#D2492E', beard: 'none'}} pose={{mood: 'smile'}} />
              </g>
            </EmptyFrame>
            {[0, 1, 2, 3].map((k) => (
              <circle key={k} cx={Math.cos(frame * 0.05 + k * 1.6) * 110} cy={Math.sin(frame * 0.05 + k * 1.6) * 130} r={8} fill={C.goldLight} />
            ))}
          </g>
        </Panel>
      );
    },
    // « comme je suis privé… je serai privé » : Yossef, Chimon… et Binyamin
    r5: ({frame, width, height}) => {
      const b = cueFrame('e4s10_07_rachi', 'Binyamin');
      return (
        <Panel frame={frame} width={width} height={height}>
          <g opacity={ease(frame, cueFrame('e4s10_07_rachi', 'Yossef') - 20, cueFrame('e4s10_07_rachi', 'Yossef'), 1, 0)} transform={`scale(${pop(frame, 10)})`}>
            <Sign x={0} y={-20} s={2.2} kind="?" />
          </g>
          {[
            {k: -1, at: cueFrame('e4s10_07_rachi', 'Yossef'), look: {coat: '#E9E4DA', stripe: '#D2492E', beard: 'none' as const}, faded: true},
            {k: 0, at: cueFrame('e4s10_07_rachi', 'Chimon'), look: FAMILY.chimon, faded: true},
            {k: 1, at: b, look: FAMILY.binyamin, faded: frame > b + 30},
          ].map(({k, at, look, faded}) => (
            <g key={k} transform={`translate(${k * 170},0) scale(${pop(frame, at)})`}>
              <EmptyFrame x={0} y={0} s={0.9} faded={faded}>
                <g transform="translate(0,70) scale(0.3)">
                  <Hebrew x={0} y={0} uid={`r5${k}`} frame={frame} look={look} pose={{mood: 'worried'}} />
                </g>
              </EmptyFrame>
            </g>
          ))}
          <g transform={`scale(${pop(frame, b + 40)})`}>
            <Sign x={170} y={-150} s={0.7} kind="?" />
          </g>
        </Panel>
      );
    },
  },
});
