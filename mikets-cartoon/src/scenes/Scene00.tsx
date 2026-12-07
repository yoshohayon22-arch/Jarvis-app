import React from 'react';
import {blink, clamp, ease, track, wiggle} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {Courtier} from '../components/Courtier';
import {Cow, Stalk} from '../components/Dream';
import {NightNile, PalaceDoors, Prison} from '../components/Sets';
import {ROOM} from '../components/ThroneRoom';
import {Yossef} from '../components/Yossef';
import {Flash, Tag, Thought, ThroneStage, WORLD, peak, pharaohIdle, pop, shots} from './common';

// SCÈNE 0 — Ouverture : le Nil, la prison, les rêves de Pharaon, l'échanson se souvient.
const FLOOR = ROOM.floorY + 105;

export const S00 = makeScene({
  id: 'S00',
  world: WORLD,
  bg: '#0E1238',
  steps: [
    {id: 'nil', kind: 'action', frames: 50},
    {id: 'n1', kind: 'line', audio: 's00_01_narrateur', tail: 10},
    {id: 'n2', kind: 'line', audio: 's00_02_narrateur', tail: 12},
    {id: 'ech', kind: 'line', audio: 's00_03_echanson', tail: 14},
    {id: 'portes', kind: 'action', frames: 110},
  ],
  camera: (m) => {
    const A = m.cue('n1', 'Yossef', 0, 0.22);
    const B = m.cue('n1', 'Une', 0, 0.58);
    const N = m.at('n2');
    const M = m.cue('n2', 'Aucun', 0, 0.6);
    const E = m.at('ech');
    const D = m.at('portes');
    return shots(
      [
        [0, 'nilA'],
        [A - 1, 'nilB'],
        [A, 'prisonA'],
        [B - 1, 'prisonB'],
        [B, 'echA'],
        [N - 1, 'echB'],
        [N, 'nuitA'],
        [M - 14, 'nuitB'],
        [M, 'sages'],
        [E - 1, 'sages'],
        [E, 'echC'],
        [E + 70, 'echD'],
        [D - 1, 'echD'],
        [D, 'porteA'],
        [m.end, 'porteB'],
      ],
      {
        nilA: {l: [1200, 900, 2400], p: [1300, 1100, 1237]},
        nilB: {l: [1200, 1050, 2000], p: [1100, 1100, 1237]},
        prisonA: {l: [1250, 1300, 2100], p: [1300, 1250, 1237]},
        prisonB: {l: [1150, 1480, 1300], p: [1130, 1480, 800]},
        echA: {l: [760, 1420, 1300], p: [700, 1400, 800]},
        echB: {l: [730, 1400, 1150], p: [700, 1380, 740]},
        nuitA: {l: [1700, 960, 1650], p: [1740, 1000, 1050]},
        nuitB: {l: [1720, 930, 1500], p: [1760, 980, 980]},
        sages: {l: [900, 1400, 1500], p: [860, 1380, 1000]},
        echC: {l: [1400, 1300, 1800], p: [1350, 1300, 1100]},
        echD: {l: [1320, 1400, 1100], p: [1280, 1400, 760]},
        porteA: {l: [1200, 1300, 1500], p: [1200, 1250, 1100]},
        porteB: {l: [1200, 1380, 1100], p: [1200, 1350, 820]},
      },
    );
  },
  sfx: [{step: 'portes', offset: 20, file: 'sfx_lumiere', volume: 0.5}],
  render: (c) => {
    const {s} = c;
    const A = c.cue('n1', 'Yossef', 0, 0.22);
    const B = c.cue('n1', 'Une', 0, 0.58);
    const forgot = c.cue('n1', 'mais', 0, 0.85);
    const N = c.at('n2');
    const J = c.cue('n2', 'deux', 0, 0.3);
    const M = c.cue('n2', 'Aucun', 0, 0.6);
    const E = c.at('ech');
    const D = c.at('portes');

    if (s < A) return <NightNile frame={s} />;

    if (s < B)
      return (
        <g>
          <Prison frame={s} />
          <Yossef
            x={1120}
            y={1870}
            scale={1.1}
            frame={s}
            pose={{prisoner: true, head: track(s, [[A, 20], [A + 50, 20], [A + 80, -14]]), mood: 'neutral', eyeOpen: blink(s, 2), lookX: 0.6, lookY: s > A + 60 ? -0.9 : 0.4, nearArm: [6, 10], farArm: [-6, -8]}}
          />
        </g>
      );

    if (s >= D) {
      const open = ease(s, D + 8, D + 70, 0, 1);
      return (
        <g>
          <PalaceDoors frame={s} open={open} />
          <g opacity={ease(s, D + 26, D + 50, 0, 1)}>
            <Yossef x={1130 + ease(s, D + 30, D + 110, 0, 70)} y={1860} scale={1.15} frame={s} pose={{walk: ease(s, D + 30, D + 44, 0, 0.8), walkPhase: s * 0.26, head: -2, mood: 'smile', eyeOpen: blink(s, 1), lookX: 0.7, lookY: -0.2}} />
          </g>
        </g>
      );
    }

    // Le palais : l'échanson (qui a oublié), la nuit des rêves, les sages, l'échanson qui se souvient.
    const night = s >= N ? ease(s, M - 10, M + 6, 1, 0) : 0;
    const jolt = peak(s, J + 6, 10) + peak(s, J + 40, 10);
    const asleep = s >= N && s < J;
    const shrug = s >= M ? ease(s, M + 6, M + 22, 0, 1) * (s < E ? 1 : ease(s, E, E + 14, 1, 0)) : 0;
    const eM = c.mouth('ech');
    const eOn = c.speaking('ech');
    const remember = s >= E;
    return (
      <g>
        <ThroneStage
          c={c}
          yossef={null}
          pharaoh={pharaohIdle(c, [], {
            lean: asleep ? -6 : 4 - jolt * 8 + (remember ? 6 : 0),
            head: asleep ? 14 + Math.sin(s * 0.08) * 2 : 2 - jolt * 8,
            eyeOpen: asleep ? 0.06 : s < M ? 1.15 : blink(s, 7, 90),
            brows: asleep ? 0.3 : s < M ? 1 : remember ? 0.9 : 0.1,
            arm: s >= J && s < M ? [40, 120] : [14, 62],
            lookX: remember ? -0.9 : s >= M ? -0.8 : 0,
            lookY: remember ? 0.5 : 0.2,
          })}
        >
          {/* les sages qui ne savent pas */}
          {s >= N
            ? [0, 1, 2].map((i) => (
                <Courtier
                  key={i}
                  uid={`sage${i}`}
                  x={560 + i * 250}
                  y={FLOOR + (i === 1 ? 20 : 0)}
                  scale={1.02}
                  frame={s}
                  seed={i * 3}
                  hat="cone"
                  beard={i !== 1}
                  robe={['#7A4FA0', '#2E7F8C', '#A0452E'][i]}
                  shrug={shrug}
                  mood={s >= M && s < E ? 'worried' : 'neutral'}
                  nod={shrug * (i - 1) * 8}
                  eyeOpen={blink(s, 11 + i)}
                  lookX={remember ? 0.8 : i === 0 ? 0.6 : -0.3}
                  dir={1}
                />
              ))
            : null}
          {/* l'échanson */}
          <Courtier
            uid="ech"
            x={s < N ? 720 : 1280}
            y={FLOOR + 40}
            scale={1.12}
            frame={s}
            dir={1}
            hat="band"
            robe="#D2492E"
            trim="#F7BE2D"
            cup={!remember}
            arm={remember ? [track(s, [[E, 30], [E + 12, -150], [E + 50, -150], [E + 66, 40]]), track(s, [[E, 80], [E + 12, -40], [E + 50, -34], [E + 66, 96]]) + wiggle(s, 3, 2) * 10] : [30 + wiggle(s, 1.4, 1) * 6, 86]}
            nod={remember ? eM * -3 : wiggle(s, 1.2, 4) * 4}
            mouth={eM}
            mood={remember ? 'worried' : 'smile'}
            eyeOpen={blink(s, 4)}
            lookX={remember ? 0.9 : 0.4}
            lookY={remember && !eOn ? 0.3 : 0}
          />
          {/* ce qu'il a oublié… puis ce dont il se souvient */}
          {s < N ? (
            <Thought uid="oubli" x={980} y={FLOOR - 620} r={150} scale={pop(s, B + 10) * ease(s, forgot + 8, forgot + 26, 1, 0)} tailTo={[790, FLOOR - 420]}>
              <rect x={-160} y={-160} width={320} height={320} fill="#3A3658" />
              <Yossef x={-30} y={210} scale={0.72} frame={s} pose={{prisoner: true, head: 16, eyeOpen: 1, lookX: 0.5, lookY: 0.4}} />
            </Thought>
          ) : null}
          {remember ? (
            <Thought uid="souvenir" x={1560} y={FLOOR - 640} r={160} scale={pop(s, E + 40)} tailTo={[1350, FLOOR - 440]}>
              <rect x={-170} y={-170} width={340} height={340} fill="#3A3658" />
              <path d="M 60,-170 L 170,-170 L 40,170 L -90,170 Z" fill="#CFE0FF" opacity={0.35} />
              <Yossef x={-30} y={220} scale={0.76} frame={s} pose={{prisoner: true, head: -8, mood: 'smile', eyeOpen: 1, lookX: 0.6, lookY: -0.4}} />
            </Thought>
          ) : null}
          {/* les deux rêves au-dessus de Pharaon */}
          {s >= N && s < E ? (
            <g opacity={ease(s, M + 30, M + 50, 1, 0.0)}>
              <Thought uid="r1" x={1560} y={640} r={130} scale={pop(s, J - 40)} tailTo={[1840, 860]}>
                <rect x={-140} y={-140} width={280} height={280} fill="#5B7FD0" />
                <rect x={-140} y={40} width={280} height={100} fill="#8FCB6B" />
                <Cow uid="b1" x={0} y={84} fat frame={s} scale={0.62} />
              </Thought>
              <Thought uid="r2" x={1830} y={470} r={130} scale={pop(s, J + 24)} tailTo={[1900, 800]}>
                <rect x={-140} y={-140} width={280} height={280} fill="#5B7FD0" />
                <rect x={-140} y={70} width={280} height={70} fill="#E9C766" />
                <Stalk x={0} y={120} frame={s} dry={false} scale={0.27} />
              </Thought>
            </g>
          ) : null}
        </ThroneStage>
        {night > 0 ? <rect width={2400} height={2200} fill="#141A5C" opacity={0.5 * night} style={{mixBlendMode: 'multiply'}} /> : null}
      </g>
    );
  },
  overlay: (c) => {
    const {s} = c;
    const A = c.cue('n1', 'Yossef', 0, 0.22);
    const B = c.cue('n1', 'Une', 0, 0.58);
    const N = c.at('n2');
    const M = c.cue('n2', 'Aucun', 0, 0.6);
    const E = c.at('ech');
    const D = c.at('portes');
    const cut = [A, B, N, M, E].reduce((a, t) => Math.max(a, peak(s, t, 5)), 0);
    return (
      <>
        {s >= A && s < B ? <Tag c={c} text="Yossef" wx={1126} wy={1370} at={A + 14} /> : null}
        {s >= B && s < N ? <Tag c={c} text="L'échanson" wx={730} wy={FLOOR - 470} at={B + 8} duration={64} /> : null}
        {s >= N && s < M ? <Tag c={c} text="Pharaon" wx={1768} wy={935} at={N + 14} tail="right" /> : null}
        {s >= M && s < E ? <Tag c={c} text="Les sages" wx={815} wy={FLOOR - 560} at={M + 10} duration={60} /> : null}
        <Flash amount={cut * 0.5} color="#0E1238" />
        <Flash amount={clamp(ease(s, D + 60, c.end, 0, 0.55))} color="#FFF6D0" />
        <Flash amount={ease(s, 0, 16, 1, 0)} color="#0E1238" />
      </>
    );
  },
});
