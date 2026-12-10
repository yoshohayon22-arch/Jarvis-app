import React from 'react';
import {C} from '../theme';
import {blink, ease} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {cueFrame} from '../lib/words';
import {Courtier} from '../components/Courtier';
import {Flash, Panel, Tag, pop, shots} from '../scenes/common';
import {ProvisionSack} from '../ep2/common';
import {FAMILY, Hebrew} from './characters';
import {Family, Placed, talk} from './common';
import {Jar} from './props';
import {Canaan, W4} from './sets';
import {BN, FL, NINE, SPOTS, YK} from './E4S05';
import {Camel, Cradle, Sign} from './icons';

// ÉPISODE 4 — SCÈNE 7 : la famine continue (43, 1-7).

export const E4S07 = makeScene({
  id: 'E4S07',
  world: W4,
  bg: '#1E0F24',
  steps: [
    {id: 'saisons', kind: 'action', frames: 130},
    {id: 'n1', kind: 'line', audio: 'e4s07_01_narrateur', tail: 20},
    {id: 'r1', kind: 'rachi', audio: 'e4s07_02_rachi', side: 'left'},
    {id: 'ya1', kind: 'line', audio: 'e4s07_03_yaakov', tail: 14},
    {id: 'ye1', kind: 'line', audio: 'e4s07_04_yehouda', tail: 14},
    {id: 'r2', kind: 'rachi', audio: 'e4s07_05_rachi', side: 'right'},
    {id: 'ya2', kind: 'line', audio: 'e4s07_06_yaakov', tail: 14},
    {id: 'fr', kind: 'line', audio: 'e4s07_07_freres', tail: 14},
    {id: 'r3', kind: 'rachi', audio: 'e4s07_08_rachi', side: 'left'},
  ],
  camera: (m) =>
    shots(
      [
        [0, 'large'],
        [m.at('n1') + 40, 'large'],
        [m.at('n1') + 80, 'sac'],
        [m.at('ya1') - 1, 'sac'],
        [m.at('ya1'), 'yaakov'],
        [m.at('ye1') - 1, 'yaakov'],
        [m.at('ye1'), 'yehouda'],
        [m.at('ya2') - 1, 'yehouda'],
        [m.at('ya2'), 'yaakov'],
        [m.at('fr') - 1, 'yaakov'],
        [m.at('fr'), 'freres'],
        [m.end, 'freres'],
      ],
      {
        large: {l: [1200, 1350, 2400], p: [1300, 1450, 1237]},
        sac: {l: [1400, 1660, 1500], p: [1400, 1680, 950]},
        yaakov: {l: [1700, 1640, 1300], p: [1820, 1660, 800]},
        yehouda: {l: [1400, 1650, 1400], p: [1400, 1670, 850]},
        freres: {l: [850, 1620, 1700], p: [800, 1650, 1100]},
      },
    ),
  render: (c) => {
    const {s} = c;
    const N = c.at('n1');
    // les saisons passent : la terre se dessèche
    const dry = ease(s, 0, 120, 0.55, 0.95);
    const season = ease(s, 0, 120, 0, 1);
    const sackEmpty = ease(s, N + 60, N + 110, 0, 1);
    const womanIn = ease(s, N + 100, N + 140, 0, 1);
    const list: Placed[] = NINE.map((who, i) => {
      const [x, y] = SPOTS[who];
      const isY = who === 'yehouda';
      return {
        who,
        x: isY ? x + 160 : x,
        y,
        s: 0.95,
        pose: talk(c, isY ? ['ye1', 'fr'] : ['fr'], {
          brow: 'sad',
          mood: 'worried',
          lookX: 0.8,
          lookY: 0,
          eyeOpen: blink(s, i) * 0.9,
          ...(isY && c.speaking('ye1') ? {nearArm: [-80, -40] as [number, number], brow: 'hard' as const} : {}),
        }, i),
      };
    });
    return (
      <g>
        <Canaan frame={s} time={0.15 + Math.sin(season * Math.PI) * 0.4} dry={dry} />
        {/* le dernier sac se vide */}
        <g transform={`translate(1450,${FL + 90}) scale(1,${1 - sackEmpty * 0.55})`}>
          <ProvisionSack x={0} y={0} s={1.1} />
        </g>
        {sackEmpty > 0.4 ? [0, 1, 2].map((k) => <circle key={k} cx={1400 + k * 40} cy={FL + 140} r={6} fill={C.goldLight} />) : null}
        <Family c={c} list={list} />
        {/* une femme de la famille montre la jarre vide */}
        {womanIn > 0 ? (
          <g opacity={womanIn}>
            <Courtier x={1180} y={FL + 60} uid="femme" frame={s} scale={0.95} dir={1} robe="#C2577A" trim="#F2C14E" hat="cloth" arm={[-70, -30]} mood="worried" lookX={0.6} eyeOpen={blink(s, 30)} />
            <Jar x={1280} y={FL - 80} s={0.55} tilt={-30} empty />
          </g>
        ) : null}
        <Hebrew x={BN.x} y={BN.y} uid="binyamin" frame={s} dir={-1} look={FAMILY.binyamin} pose={{mood: 'worried', brow: 'sad', lookX: 0.6, eyeOpen: blink(s, 41)}} />
        <Hebrew
          x={YK.x}
          y={YK.y}
          uid="yaakov"
          frame={s}
          dir={-1}
          look={FAMILY.yaakov}
          pose={talk(c, ['ya1', 'ya2'], {staff: true, mood: 'worried', brow: 'sad', lookX: 0.7, lookY: 0.1}, 40)}
        />
      </g>
    );
  },
  overlay: (c) => (
    <>
      <Flash amount={ease(c.s, 0, 14, 1, 0)} color="#1E0F24" />
      <Tag c={c} text="Une femme de la famille" size={0.85} wx={1180} wy={FL - 390} at={c.at('n1') + 130} duration={75} />
    </>
  ),
  rachiExtra: {
    // « quand ils eurent fini » : la nourriture épuisée — pas comme les chameaux qui n'ont plus soif
    r1: ({frame, width, height}) => {
      const camel = cueFrame('e4s07_02_rachi', 'chameaux');
      const fin = cueFrame('e4s07_02_rachi', 'épuisée') - 20;
      return (
        <Panel frame={frame} width={width} height={height}>
          <g opacity={ease(frame, fin - 15, fin, 1, 0)}>
            <g transform={`translate(-160,170) scale(${pop(frame, 10) * 0.42})`}>
              <Hebrew x={0} y={0} uid="r1yh" frame={frame} look={FAMILY.yehouda} pose={{nearArm: [-70, -50], mouth: Math.abs(Math.sin(frame * 0.3)) * 0.5}} />
            </g>
            {[0, 1].map((k) => (
              <g key={k} transform={`translate(${-40 + k * 90},180) scale(${pop(frame, 30 + k * 10) * 0.36})`}>
                <Hebrew x={0} y={0} uid={`r1f${k}`} frame={frame} dir={-1} look={k ? FAMILY.gad : FAMILY.dan} pose={{lookX: -0.5}} />
              </g>
            ))}
            <g transform={`translate(190,170) scale(${pop(frame, 60) * 0.42})`}>
              <Hebrew x={0} y={0} uid="r1ya" frame={frame} dir={-1} look={FAMILY.yaakov} pose={{staff: true, mood: 'worried'}} />
            </g>
          </g>
          <g transform={`translate(-150,40) scale(${pop(frame, cueFrame('e4s07_02_rachi', 'épuisée') - 20)})`}>
            <g transform="scale(1,0.45)">
              <ProvisionSack x={0} y={60} s={1.4} />
            </g>
            <Sign x={60} y={-90} s={0.8} kind="!" />
          </g>
          <g transform={`translate(140,110) scale(${pop(frame, camel) * 0.8})`}>
            <Camel x={0} y={0} drink={Math.max(0, Math.sin(frame * 0.08)) * 0.6} />
            <rect x={120} y={-30} width={120} height={30} rx={8} fill="#6FB3E0" stroke={C.outline} strokeWidth={5} />
            <g transform={`scale(${pop(frame, camel + 70)})`}>
              <Sign x={20} y={-280} s={0.9} kind="ok" />
            </g>
          </g>
        </Panel>
      );
    },
    // « Ha'ède hé'id » : un avertissement devant des témoins ; Onkelos : « seulement avec votre frère »
    r2: ({frame, width, height}) => {
      const ok = cueFrame('e4s07_05_rachi', 'Onkelos');
      return (
        <Panel frame={frame} width={width} height={height}>
          <g opacity={ease(frame, ok - 10, ok + 5, 1, 0.25)}>
            {[-1, 1].map((k) => (
              <g key={k} transform={`translate(${k * 170},150) scale(${pop(frame, 30 + (k + 1) * 20) * 0.38})`}>
                <Hebrew x={0} y={0} uid={`tm${k}`} frame={frame} dir={k > 0 ? -1 : 1} look={{coat: '#8E8E8E', stripe: '#D9D0C0', beard: 'full'}} pose={{nearArm: [-60, -40], lookX: -k * 0.5}} />
              </g>
            ))}
            <g transform={`translate(0,40) scale(${pop(frame, 10) * 0.42})`}>
              <Hebrew x={0} y={0} uid="tm0" frame={frame} look={{coat: '#E9E4DA', stripe: C.gold, beard: 'none'}} pose={{nearArm: [-150, -30], mood: 'neutral', brow: 'hard'}} />
            </g>
          </g>
          {frame > ok - 10 ? (
            <g transform={`translate(0,${-40}) scale(${pop(frame, ok)})`}>
              <rect x={-230} y={-150} width={460} height={300} rx={24} fill="#FFFFFF" opacity={0.9} />
              {[-1, 1].map((k) => (
                <g key={k} transform={`translate(${k * 60},120) scale(0.36)`}>
                  <Hebrew x={0} y={0} uid={`av${k}`} frame={frame} dir={k > 0 ? -1 : 1} look={k > 0 ? FAMILY.binyamin : FAMILY.yehouda} pose={{mood: 'smile', nearArm: [40, -20]}} />
                </g>
              ))}
              <Sign x={0} y={-110} s={0.8} kind="ok" />
            </g>
          ) : null}
        </Panel>
      );
    },
    // les questions précises… jusqu'au bois de leurs berceaux
    r3: ({frame, width, height}) => {
      const b = cueFrame('e4s07_08_rachi', 'berceaux');
      return (
        <Panel frame={frame} width={width} height={height}>
          {[0, 1, 2].map((k) => (
            <g key={k} transform={`translate(${-170 + k * 170},${60}) scale(${pop(frame, b - 10 + k * 12) * 0.9})`}>
              <Cradle x={0} y={0} wood={['#A86A34', '#C9884A', '#7A4A24'][k]} rock={Math.sin(frame * 0.08 + k) * 6} />
            </g>
          ))}
          {[0, 1, 2].map((k) => (
            <g key={`q${k}`} transform={`scale(${pop(frame, b + 40 + k * 10)})`}>
              <Sign x={-170 + k * 170} y={-130} s={0.7} kind="?" />
            </g>
          ))}
        </Panel>
      );
    },
  },
});
