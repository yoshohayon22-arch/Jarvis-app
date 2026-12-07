import React from 'react';
import {C, STROKE} from '../theme';
import {blink, clamp, ease, track} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {Courtier} from '../components/Courtier';
import {Panel, Tag, pop, shots, voice} from '../scenes/common';
import {viceroy} from './common';
import {Horse, Sword} from './props';
import {AVENUE, Procession, ROAD_Y} from './procession';

// ÉPISODE 2 — SCÈNE 4 : « Sans toi, personne ne bouge » (v. 44).
const PHX = 2700;
const YOX = 1720;

export const E2S04 = makeScene({
  id: 'E2S04',
  world: AVENUE,
  bg: '#3F8FE0',
  steps: [
    {id: 'arret', kind: 'action', frames: 50},
    {id: 'p1', kind: 'line', audio: 'e2s04_01_pharaon', tail: 20},
    {id: 'r1', kind: 'rachi', audio: 'e2s04_02_rachi', side: 'left'},
    {id: 'geste', kind: 'action', frames: 210},
    {id: 'r2', kind: 'rachi', audio: 'e2s04_03_rachi', side: 'right'},
    {id: 'fin', kind: 'action', frames: 40},
  ],
  camera: (m) => {
    const G = m.at('geste');
    return shots(
      [
        [0, 'wide'],
        [m.at('p1') - 10, 'wide'],
        [m.at('p1') + 10, 'pharaoh'],
        [G, 'pharaoh'],
        [G + 1, 'gens'],
        [G + 100, 'gens'],
        [G + 101, 'yossef'],
        [G + 135, 'yossef'],
        [G + 136, 'gens'],
        [m.at('fin'), 'gens'],
        [m.end, 'wide'],
      ],
      {
        wide: {l: [2000, 1300, 2600], p: [2050, 1300, 1237]},
        pharaoh: {l: [PHX + 200, 1150, 1500], p: [PHX + 60, 1100, 880]},
        gens: {l: [1000, 1420, 1500], p: [950, 1400, 960]},
        yossef: {l: [YOX + 60, 1150, 1100], p: [YOX + 20, 1150, 700]},
      },
    );
  },
  render: (c) => {
    const {s} = c;
    const G = c.at('geste');
    const v = voice(c, ['p1']);
    // Le soldat porte la main à son épée, le cavalier s'apprête à monter… ils s'arrêtent et regardent Yossef.
    const reach = ease(s, G + 10, G + 40, 0, 1);
    const freeze = s > G + 40 && s < G + 140;
    const look = ease(s, G + 44, G + 56, 0, 1) * ease(s, G + 140, G + 150, 1, 0);
    const nod = s > G + 108 && s < G + 128 ? Math.sin((s - G - 108) * 0.32) * 10 : 0;
    const go = ease(s, G + 140, G + 200, 0, 1);
    const draw = s < G + 40 ? 0 : s > G + 150 ? ease(s, G + 150, G + 170, 0.3, 1) : 0.3;
    const mount = ease(s, G + 150, G + 175, 0, 1);
    const ride = ease(s, G + 170, G + 210, 0, 1, (t) => t * t);
    const horseX = 640 - ride * 900;
    const crowdHush = 0;
    return (
      <Procession
        c={c}
        phX={PHX}
        yoX={YOX}
        speed={0}
        dist={0}
        pharaoh={{
          lean: -4,
          head: v.m * 2,
          arm: s > c.at('p1') - 10 ? [track(s, [[c.at('p1') - 10, 40], [c.at('p1') + 8, 150]]) + v.g * 8, 10 + v.g * 10] : [40, 60],
          mouth: v.m,
          mood: 'neutral',
          brows: 0.4,
          eyeOpen: blink(s, 7, 90),
          lookX: -0.6,
          lookY: 0.2,
        }}
        yossef={viceroy(c, [], {head: 4 + nod, lookX: s > G + 60 && s < G + 140 ? -0.8 : 0.7, lookY: 0.3})}
        kneel={() => 0}
        cheer={crowdHush}
        heralds={null}
        mid={
          <g>
            {/* le cavalier et son cheval */}
            <Horse x={horseX} y={ROAD_Y - 10} scale={0.95} phase={s * 0.25} gallop={ride} uid="hs4" frame={s} />
            <g transform={`translate(${mount * 40 - ride * 900},${-mount * 150})`}>
              <clipPath id="ride-clip">
                <rect x={-400} y={-400} width={4800} height={ROAD_Y - 10 - 150 + 400 + (1 - mount) * 400} />
              </clipPath>
              <g clipPath="url(#ride-clip)">
                <Courtier uid="rider" x={560} y={ROAD_Y + 10} frame={s} hat="band" robe="#3E8A5E" dir={look > 0.5 || mount > 0 ? 1 : -1} kneel={freeze ? 0.35 : 0} arm={reach > 0 && mount === 0 ? [-60 * reach, -40 * reach] : [10, 4]} lookX={look > 0.5 ? 0.9 : 0.4} eyeOpen={blink(s, 70)} seed={6} />
              </g>
            </g>
            {/* le soldat */}
            <g transform={`translate(${go * -700},0)`}>
              <Courtier
                uid="soldat"
                x={1150}
                y={ROAD_Y + 60}
                frame={s}
                hat="band"
                robe="#A0452E"
                trim={C.goldDark}
                dir={-1 + look * 2 > 0 ? 1 : -1}
                arm={[30 + reach * 10, 60 - reach * 40]}
                held={<Sword rot={-150 + (1 - draw) * 40} out={0.2 + draw * 0.8} />}
                lookX={look > 0.5 ? 0.9 : 0.5}
                eyeOpen={blink(s, 71)}
                nod={go > 0 ? Math.sin(s * 0.4) * 3 : 0}
                seed={8}
              />
            </g>
          </g>
        }
      />
    );
  },
  overlay: (c) => <Tag c={c} text="Pharaon" wx={PHX - 20} wy={ROAD_Y - 640} at={10} duration={60} />,
  rachiExtra: {
    // « La main » pour prendre une arme, « le pied » pour monter à cheval.
    r2: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <g transform={`translate(-130,-40) scale(${1.4 * pop(frame, 10)}) rotate(-30)`}>
          <Sword out={1} />
        </g>
        <g transform={`translate(160,150) scale(${0.45 * pop(frame, 90)})`}>
          <Horse x={0} y={0} phase={frame * 0.2} gallop={0.4} uid="hp4" frame={frame} />
        </g>
        <path d="M -20,160 L 20,-160" stroke={C.outline} strokeWidth={6} strokeDasharray="12 12" opacity={clamp(frame / 60)} />
      </Panel>
    ),
  },
});
