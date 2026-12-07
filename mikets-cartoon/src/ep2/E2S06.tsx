import React from 'react';
import {C, STROKE} from '../theme';
import {blink, clamp, ease, rand} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {Courtier} from '../components/Courtier';
import {EgyptLand, Granary, LAND, Sack} from '../components/Egypt';
import {Flash, Panel, pop, shots} from '../scenes/common';
import {Dots} from './common';
import {Person, Sickle, Tablet} from './props';

// ÉPISODE 2 — SCÈNE 6 : les greniers débordent (v. 47-49).
const GROUND = LAND.horizon + 620;
const SCRIBE = {x: 560, y: 1960};

/** Gerbe de blé liée. */
const Sheaf: React.FC<{x: number; y: number; s: number}> = ({x, y, s}) =>
  s <= 0 ? null : (
    <g transform={`translate(${x},${y}) scale(${s})`}>
      {[-24, -12, 0, 12, 24].map((a) => (
        <g key={a} transform={`rotate(${a})`}>
          <path d="M 0,0 L 0,-120" stroke="#C9A03A" strokeWidth={8} strokeLinecap="round" />
          <ellipse cx={0} cy={-132} rx={11} ry={24} fill={C.goldLight} stroke={C.goldDark} strokeWidth={3} />
        </g>
      ))}
      <rect x={-22} y={-64} width={44} height={14} rx={6} fill="#8A552A" stroke={C.outline} strokeWidth={3} />
    </g>
  );

/** La dune de sacs qui monte derrière le scribe. `n` sacs visibles. */
const SackDune: React.FC<{n: number}> = ({n}) => {
  const out: React.ReactNode[] = [];
  let k = 0;
  for (let row = 0; row < 12; row++) {
    const count = 22 - row * 2;
    for (let i = 0; i < count; i++) {
      if (k >= n) break;
      const x = 900 + (row * 60) + i * 70 + (row % 2) * 35;
      const y = 2010 - row * 62;
      out.push(<Sack key={k} x={x} y={y} scale={1.4} pop={clamp((n - k) / 2)} />);
      k++;
    }
  }
  return <g>{out}</g>;
};

export const E2S06 = makeScene({
  id: 'E2S06',
  world: {w: 2400, h: 2200},
  bg: '#3F8FE0',
  steps: [
    {id: 'champs', kind: 'action', frames: 40},
    {id: 'n1', kind: 'line', audio: 'e2s06_01_narrateur', tail: 10},
    {id: 'r1', kind: 'rachi', audio: 'e2s06_02_rachi', side: 'right'},
    {id: 'saisons', kind: 'action', frames: 130},
    {id: 'n2', kind: 'line', audio: 'e2s06_03_narrateur', tail: 20},
    {id: 'r2', kind: 'rachi', audio: 'e2s06_04_rachi', side: 'left'},
    {id: 'scribe', kind: 'action', frames: 24},
    {id: 'n3', kind: 'line', audio: 'e2s06_05_narrateur', tail: 30},
    {id: 'r3', kind: 'rachi', audio: 'e2s06_06_rachi', side: 'right'},
    {id: 'fin', kind: 'action', frames: 60},
  ],
  camera: (m) =>
    shots(
      [
        [0, 'champsLarge'],
        [m.at('n1') + 20, 'moisson'],
        [m.at('saisons') - 1, 'moisson'],
        [m.at('saisons') + 20, 'champsLarge'],
        [m.at('n2') - 1, 'champsLarge'],
        [m.at('n2'), 'ville'],
        [m.at('scribe') + 11, 'ville'],
        [m.at('scribe') + 12, 'scribe'],
        [m.at('n3') + 120, 'dune'],
        [m.at('fin'), 'dune'],
        [m.end, 'dune'],
      ],
      {
        champsLarge: {l: [1200, 1300, 2400], p: [1100, 1400, 1237]},
        moisson: {l: [1150, 1550, 1700], p: [1000, 1600, 1000]},
        ville: {l: [1150, 1500, 2100], p: [800, 1650, 1237]},
        scribe: {l: [1000, 1650, 1500], p: [760, 1600, 1000]},
        dune: {l: [1250, 1450, 2350], p: [1000, 1450, 1237]},
      },
    ),
  render: (c) => {
    const {s} = c;
    const S = c.at('saisons');
    const N2 = c.at('n2');
    const SC = c.at('scribe');
    const N3 = c.at('n3');
    const F = c.at('fin');
    if (s >= SC + 12) {
      // Le scribe compte… la dune de sacs monte… il finit par poser son stylet.
      const n = Math.floor(ease(s, N3, F + 20, 6, 150, (t) => t * t));
      const marks = ease(s, N3 + 10, N3 + 150, 0, 30);
      const giveUp = ease(s, F - 30, F, 0, 1);
      const shrug = ease(s, F + 4, F + 20, 0, 1);
      const writing = s < F - 30;
      return (
        <g>
          <EgyptLand frame={s} abundance={1} granaries={1} />
          <SackDune n={n} />
          <Courtier
            uid="scribe"
            x={SCRIBE.x}
            y={SCRIBE.y}
            scale={1.3}
            frame={s}
            hat="cone"
            robe={C.cream}
            trim={C.lapis}
            kneel={0.55}
            shrug={shrug}
            arm={shrug > 0 ? undefined : [writing ? 40 + Math.sin(s * 0.9) * 8 : 40 - giveUp * 50, writing ? 70 + Math.sin(s * 0.7) * 10 : 70 - giveUp * 60]}
            held={shrug > 0 ? null : <path d="M 0,0 L 0,46" stroke="#5A3A1E" strokeWidth={7} strokeLinecap="round" />}
            lookX={writing ? 0.5 : 0.9}
            lookY={writing ? 0.8 : -0.4}
            mood={shrug > 0.5 ? 'smile' : 'neutral'}
            eyeOpen={blink(s, 33)}
            seed={21}
          />
          <g transform={`translate(${SCRIBE.x + 190},${SCRIBE.y - 150}) scale(1.8)`}>
            <Tablet rot={-6} marks={marks} />
          </g>
          {/* le stylet tombe */}
          {shrug > 0 ? <path transform={`translate(${SCRIBE.x + 160},${SCRIBE.y - 20 + ease(s, F + 4, F + 14, -60, 0)}) rotate(70)`} d="M 0,0 L 0,46" stroke="#5A3A1E" strokeWidth={7} strokeLinecap="round" /> : null}
        </g>
      );
    }
    // Les champs : moisson, gerbes, saisons qui passent, puis les greniers des villes.
    const seasons = ease(s, S, S + 120, 0, 1);
    const reap = s < S + 120 ? 1 : 0;
    const city = ease(s, N2, N2 + 100, 0, 1);
    const workers = [500, 820, 1140, 1460, 1780];
    return (
      <g>
        <EgyptLand frame={s} abundance={1} granaries={city} />
        {/* soleil qui file : les années passent */}
        {seasons > 0 && seasons < 1 ? (
          <g>
            {Array.from({length: 7}).map((_, i) => {
              const t = clamp(seasons * 7 - i);
              if (t <= 0 || t >= 1) return null;
              return <circle key={i} cx={200 + t * 2000} cy={700 - Math.sin(t * Math.PI) * 500} r={90} fill="#FFE45C" stroke="#F7A82D" strokeWidth={10} />;
            })}
          </g>
        ) : null}
        {workers.map((x, i) => {
          const sw = Math.sin(s * 0.22 + i * 1.3);
          return (
            <g key={i}>
              {Array.from({length: 3}).map((_, j) => (
                <Sheaf key={j} x={x - 150 - j * 40} y={GROUND + 20 + j * 8} s={clamp((s - 20 - i * 12 - j * 40) / 14) * 0.9} />
              ))}
              {reap ? (
                <Courtier uid={`m${i}`} x={x} y={GROUND + 60} scale={0.95} frame={s} hat={i % 2 ? 'cloth' : 'none'} robe={['#FBF3E0', '#E8D2A2', '#FBF3E0', '#D9B77A', '#FBF3E0'][i]} kneel={0.25} arm={[-30 + sw * 40, -40 + sw * 30]} held={<Sickle rot={-60 + sw * 20} />} lookX={0.4} lookY={0.6} seed={i + 50} eyeOpen={blink(s, i + 50)} />
              ) : null}
            </g>
          );
        })}
        {/* des sacs portés vers les greniers de la ville */}
        {city > 0
          ? [0, 1, 2, 3].map((i) => {
              const t = ((s - N2) * 0.006 + i * 0.25) % 1;
              const x = 300 + t * 500;
              return (
                <g key={i} opacity={city}>
                  <Person x={x} y={LAND.horizon + 900 - t * 80} scale={1.0} seed={i + 600} frame={s} lookX={0.6} />
                  <Sack x={x + 4} y={LAND.horizon + 900 - t * 80 - 250} scale={1.3} />
                </g>
              );
            })
          : null}
        {/* les années : 1 à 7 */}
        {seasons > 0 && s < N2 + 30 ? (
          <g opacity={ease(s, N2, N2 + 30, 1, 0)}>
            {Array.from({length: 7}).map((_, i) => (
              <g key={i} transform={`translate(${620 + i * 170},820) scale(${pop(s, S + 6 + i * 16)})`}>
                <Dots x={0} y={0} n={0} r={56} />
                <Granary x={0} y={34} scale={0.32} full />
              </g>
            ))}
          </g>
        ) : null}
      </g>
    );
  },
  overlay: (c) => <Flash amount={ease(c.s, c.at('scribe') + 4, c.at('scribe') + 12, 0, 1) * ease(c.s, c.at('scribe') + 12, c.at('scribe') + 24, 1, 0)} color="#FFF6DA" />,
  rachiExtra: {
    // « À pleines poignées » : une poignée, puis une brassée, puis encore…
    r1: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(${-200 + i * 190},60) scale(${pop(frame, 20 + i * 70) * (1.1 + i * 0.4)})`}>
            {i === 0 ? (
              <g>
                <path d="M -60,0 Q -60,60 0,64 Q 60,60 60,0 Z" fill="#EDB98E" stroke={C.outline} strokeWidth={STROKE} />
                {Array.from({length: 8}).map((_, k) => (
                  <ellipse key={k} cx={-36 + (k % 4) * 24} cy={-8 - Math.floor(k / 4) * 14} rx={9} ry={14} fill={C.goldLight} stroke={C.goldDark} strokeWidth={2} />
                ))}
              </g>
            ) : (
              <Sheaf x={0} y={70} s={i === 1 ? 0.8 : 1.1} />
            )}
          </g>
        ))}
      </Panel>
    ),
    // Chaque ville garde sa récolte, avec un peu de la terre de ses champs : le blé ne pourrit pas.
    r2: ({frame, width, height}) => {
      const layers = Math.floor(clamp((frame - 20) / 200) * 6);
      return (
        <Panel frame={frame} width={width} height={height}>
          <g transform={`translate(-40,180) scale(${pop(frame, 6)})`}>
            <clipPath id="gr-cut">
              <path d="M -150,0 L -150,-200 Q -150,-400 0,-420 Q 150,-400 150,-200 L 150,0 Z" />
            </clipPath>
            <path d="M -150,0 L -150,-200 Q -150,-400 0,-420 Q 150,-400 150,-200 L 150,0 Z" fill={C.sandLight} />
            <g clipPath="url(#gr-cut)">
              {Array.from({length: layers}).map((_, i) => (
                <g key={i}>
                  <rect x={-150} y={-60 - i * 60} width={300} height={48} fill={C.goldLight} />
                  {Array.from({length: 10}).map((__, k) => (
                    <ellipse key={k} cx={-130 + k * 29} cy={-36 - i * 60} rx={7} ry={11} fill={C.gold} />
                  ))}
                  <rect x={-150} y={-72 - i * 60} width={300} height={12} fill="#7A4A26" />
                </g>
              ))}
            </g>
            <path d="M -150,0 L -150,-200 Q -150,-400 0,-420 Q 150,-400 150,-200 L 150,0 Z" fill="none" stroke={C.outline} strokeWidth={STROKE} />
          </g>
          {/* la main qui saupoudre la terre */}
          <g transform={`translate(${190},${-200 + Math.sin(frame * 0.2) * 8})`}>
            <path d="M -50,0 Q -50,50 0,54 Q 50,50 50,0 Z" fill="#EDB98E" stroke={C.outline} strokeWidth={STROKE} transform="rotate(-30)" />
            {Array.from({length: 6}).map((_, k) => {
              const t = ((frame * 0.04 + k / 6) % 1);
              return <circle key={k} cx={-60 - t * 60} cy={40 + t * 120} r={7} fill="#7A4A26" opacity={1 - t} />;
            })}
          </g>
          <g transform={`translate(190,40) scale(${pop(frame, 200)})`}>
            <circle r={44} fill="#4FA85A" stroke={C.outline} strokeWidth={STROKE} />
            <path d="M -20,0 L -4,16 L 22,-16" fill="none" stroke="#FFFFFF" strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </Panel>
      );
    },
    // « On cessa de compter » : la tablette est pleine, et le blé, lui, continue.
    r3: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <g transform={`translate(-60,-60) scale(${2.2 * pop(frame, 8)})`}>
          <Tablet marks={30} />
        </g>
        <g transform={`translate(-60,-10) scale(${pop(frame, 120)})`}>
          <path d="M -90,-60 L 90,60" stroke={C.red} strokeWidth={14} strokeLinecap="round" opacity={0.8} />
        </g>
        {Array.from({length: 40}).map((_, k) => (
          <ellipse key={k} cx={-200 + rand(k) * 400} cy={150 + rand(k + 7) * 90} rx={8 * clamp((frame - 160 - k * 3) / 10)} ry={13 * clamp((frame - 160 - k * 3) / 10)} fill={C.goldLight} stroke={C.goldDark} strokeWidth={2} />
        ))}
      </Panel>
    ),
  },
});
