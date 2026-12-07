import React from 'react';
import {C, STROKE} from '../theme';
import {blink, clamp, ease, rand, track} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {Courtier} from '../components/Courtier';
import {EgyptLand, LAND} from '../components/Egypt';
import {Yossef} from '../components/Yossef';
import {Flash, Panel, Tag, pop} from '../scenes/common';
import {Palace, follow, joinCams, viceroy} from './common';
import {Asnath, Chariot, Person} from './props';

// ÉPISODE 2 — SCÈNE 5 : Tsafenat Panéa'h, le mariage avec Asnath, puis la tournée du pays (v. 45-46).
const YX = 860;
const AX = 1200;
const FLOOR = 1855;
const POTI = 330;
const ROAD = LAND.horizon + 760;

/** Cartouche royal (ovale doré avec de petits signes), sans lettres. */
const Cartouche: React.FC<{x: number; y: number; s: number; frame: number}> = ({x, y, s, frame}) => (
  <g transform={`translate(${x},${y}) scale(${s})`}>
    <circle r={220} fill="#FFE9A8" opacity={0.25 + 0.1 * Math.sin(frame * 0.15)} />
    <rect x={-70} y={-170} width={140} height={340} rx={70} fill={C.cream} stroke={C.outline} strokeWidth={STROKE * 1.4} />
    <rect x={-58} y={-158} width={116} height={316} rx={58} fill="none" stroke={C.gold} strokeWidth={10} />
    {/* œil, plume, eau, soleil : des signes, pas des mots */}
    <g transform="translate(0,-100)">
      <path d="M -36,0 Q 0,-26 36,0 Q 0,26 -36,0 Z" fill="#FFFFFF" stroke={C.outline} strokeWidth={5} />
      <circle r={10} fill={C.lapis} />
    </g>
    <path d="M -6,-50 Q 22,-30 6,10 Q -14,-10 -6,-50 Z" fill={C.turquoise} stroke={C.outline} strokeWidth={4} />
    <path d="M -36,46 l 12,-10 l 12,10 l 12,-10 l 12,10 l 12,-10 l 12,10" fill="none" stroke={C.lapis} strokeWidth={6} />
    <circle cy={110} r={22} fill={C.red} stroke={C.outline} strokeWidth={4} />
  </g>
);

/** Pétales qui tombent pendant le mariage (unités du décor). */
const Petals: React.FC<{frame: number; amount: number}> = ({frame, amount}) =>
  amount <= 0 ? null : (
    <g opacity={amount}>
      {Array.from({length: 46}).map((_, i) => {
        const x = 300 + rand(i) * 1500 + Math.sin(frame * 0.05 + i) * 30;
        const y = ((rand(i + 30) * 2000 + frame * (3 + rand(i + 9) * 3)) % 2000) + 100;
        return (
          <ellipse key={i} cx={x} cy={y} rx={14} ry={8} transform={`rotate(${frame * 3 + i * 40} ${x} ${y})`} fill={[ '#F08AB0', '#FFFFFF', C.goldLight][i % 3]} stroke={C.outline} strokeWidth={2} />
        );
      })}
    </g>
  );

const guests = [
  {x: 150, robe: '#2456B4', hat: 'cone' as const, seed: 11},
  {x: 240, robe: '#C9762A', hat: 'band' as const, seed: 12},
  {x: POTI, robe: '#7A2E1E', hat: 'cloth' as const, seed: 13},
  {x: 470, robe: '#3E8A5E', hat: 'none' as const, seed: 14},
  {x: 580, robe: '#7A4FA0', hat: 'band' as const, seed: 15},
];

export const E2S05 = makeScene({
  id: 'E2S05',
  world: {w: 2400, h: 2200},
  bg: '#7A3E2A',
  steps: [
    {id: 'nom', kind: 'action', frames: 30},
    {id: 'n1', kind: 'line', audio: 'e2s05_01_narrateur', tail: 30},
    {id: 'r1', kind: 'rachi', audio: 'e2s05_02_rachi', side: 'right'},
    {id: 'entree', kind: 'action', frames: 70},
    {id: 'n2', kind: 'line', audio: 'e2s05_03_narrateur', tail: 20},
    {id: 'invites', kind: 'action', frames: 90},
    {id: 'r2', kind: 'rachi', audio: 'e2s05_04_rachi', side: 'right'},
    {id: 'sortie', kind: 'action', frames: 24},
    {id: 'n3', kind: 'line', audio: 'e2s05_05_narrateur', tail: 50},
  ],
  camera: (m) => {
    const E = m.at('entree');
    const I = m.at('invites');
    const N3 = m.at('n3');
    const chX = (s: number) => track(s, [[N3 - 24, -200], [m.end, 2300]]);
    const k = (f: number, l: [number, number, number], p: [number, number, number]) => ({landscape: [{f, cx: l[0], cy: l[1], vw: l[2]}], portrait: [{f, cx: p[0], cy: p[1], vw: p[2]}]});
    return joinCams(
      k(0, [1350, 1300, 2050], [1300, 1250, 1237]),
      k(m.at('n1') + 10, [1200, 1250, 1700], [900, 1250, 1000]),
      k(E - 1, [1150, 1250, 1600], [900, 1200, 1000]),
      k(E + 50, [1050, 1350, 1500], [1030, 1350, 980]),
      k(I - 1, [1050, 1350, 1500], [1030, 1350, 980]),
      k(I, [POTI + 60, 1450, 1050], [POTI + 40, 1450, 660]),
      k(m.at('sortie') - 1, [POTI + 60, 1450, 1000], [POTI + 40, 1450, 640]),
      follow(m.at('sortie'), m.end, (s) => ({
        l: [clamp(chX(s) + 200, 1000, 1400), 1550, 2200],
        p: [clamp(chX(s) + 250, 620, 1780), 1600, 1237],
      })),
    );
  },
  render: (c) => {
    const {s} = c;
    const N1 = c.at('n1');
    const E = c.at('entree');
    const N2 = c.at('n2');
    const I = c.at('invites');
    const SO = c.at('sortie');
    if (s >= SO + 12) {
      // La tournée du pays : le char de Yossef traverse champs et villages.
      const N3 = c.at('n3');
      const chX = track(s, [[N3 - 24, -200], [c.end, 2300]]);
      const people = [180, 520, 820, 1150, 1480, 1820, 2120];
      return (
        <g>
          <EgyptLand frame={s} abundance={1} />
          <path d={`M 0,${ROAD - 40} L 2400,${ROAD - 60} L 2400,${ROAD + 60} L 0,${ROAD + 80} Z`} fill="#E8CF94" stroke={C.outline} strokeWidth={STROKE * 0.6} />
          {people.map((x, i) => (
            <Person key={i} x={x} y={ROAD - 70} scale={0.9} seed={i + 900} frame={s} kneel={clamp((chX - x + 300) / 220)} lookX={chX < x ? -0.6 : 0.6} cheer={0} />
          ))}
          <Chariot x={chX} y={ROAD + 40} scale={1.15} frame={s} speed={0.8} dist={chX} uid="ch5">
            {/* Yossef debout dans le char, la main levée vers les gens */}
            <Yossef x={14} y={-62} scale={0.82} frame={s} pose={viceroy(c, [], {lookX: 0.4, lookY: 0.4, nearArm: [-60 + Math.sin(s * 0.12) * 20, -30]})} />
          </Chariot>
        </g>
      );
    }
    const name = ease(s, N1 + 20, N1 + 50, 0, 1) * ease(s, E - 10, E + 10, 1, 0);
    const aIn = ease(s, E, E + 60, 0, 1, (t) => 1 - (1 - t) * (1 - t));
    const ax = AX + (1 - aIn) * -1300;
    const wed = ease(s, N2 + 20, N2 + 60, 0, 1);
    const shy = ease(s, I + 30, I + 50, 0, 1);
    return (
      <Palace
        c={c}
        pharaoh={{
          lean: 4,
          head: 2,
          arm: s > N1 && s < E ? [70 + Math.sin(s * 0.1) * 4, 40] : s > N2 && s < I ? [60, 30] : [14, 62],
          mouth: 0,
          mood: 'smile',
          brows: 0.6,
          eyeOpen: blink(s, 7, 90),
          lookX: -0.85,
          lookY: 0.4,
        }}
        yossef={viceroy(c, [], {lookX: aIn > 0.5 ? 0.8 : 0.6, lookY: -0.1, mood: 'smile', head: wed * 3})}
        yx={YX}
        yy={FLOOR}
        mid={
          <g>
            {guests.map((g, i) => (
              <Courtier
                key={i}
                uid={`g5${i}`}
                x={g.x}
                y={FLOOR - 50}
                scale={0.86}
                frame={s}
                hat={g.hat}
                robe={g.robe}
                beard={g.x === POTI}
                trim={C.gold}
                lookX={g.x === POTI ? 0.8 - shy * 0.6 : 0.8}
                lookY={g.x === POTI ? shy * 0.9 : 0}
                eyeOpen={g.x === POTI ? 1 - shy * 0.45 : blink(s, g.seed)}
                nod={g.x === POTI ? shy * 5 : Math.sin(s * 0.08 + i) * 1.5}
                mood={g.x === POTI ? 'worried' : 'smile'}
                seed={g.seed}
              />
            ))}
          </g>
        }
      >
        {aIn > 0 ? (
          <Asnath x={ax} y={FLOOR} scale={1.0} frame={s} dir={-1} lookX={0.7} lookY={-0.1} head={Math.sin(s * 0.35) * 2 * (1 - aIn)} nearArm={wed > 0 ? [-20 * wed + 6, -10 * wed + 8] : [6, 8]} />
        ) : null}
        {/* guirlande de lotus au-dessus des mariés */}
        <g opacity={wed}>
          <path d={`M ${YX - 160},1230 Q ${(YX + AX) / 2},${1330} ${AX + 160},1230`} fill="none" stroke="#4FA85A" strokeWidth={12} />
          {Array.from({length: 9}).map((_, i) => {
            const t = i / 8;
            const x = YX - 160 + t * (AX - YX + 320);
            const y = 1230 + Math.sin(t * Math.PI) * 74;
            return <circle key={i} cx={x} cy={y} r={20} fill={i % 2 ? '#F08AB0' : C.cream} stroke={C.outline} strokeWidth={4} />;
          })}
        </g>
        <Petals frame={s} amount={wed * ease(s, I + 20, I + 40, 1, 0.3)} />
        {name > 0 ? <Cartouche x={YX + 20} y={1020} s={0.9 * name} frame={s} /> : null}
      </Palace>
    );
  },
  overlay: (c) => (
    <>
      <Tag c={c} text="Asnath" wx={AX + 10} wy={1450} at={c.at('n2') + 10} duration={80} />
      <Tag c={c} text="Poti Fera" wx={POTI + 10} wy={1440} at={c.at('invites') + 20} duration={64} />
      <Flash amount={ease(c.s, c.at('sortie') + 4, c.at('sortie') + 12, 0, 1) * ease(c.s, c.at('sortie') + 12, c.at('sortie') + 24, 1, 0)} color="#FFF6DA" />
    </>
  ),
  rachiExtra: {
    // « Celui qui explique les choses cachées » : un coffret fermé qui s'ouvre et laisse sortir la lumière.
    r1: ({frame, width, height}) => {
      const open = ease(frame, 40, 80, 0, 1);
      return (
        <Panel frame={frame} width={width} height={height}>
          <g transform={`scale(${pop(frame, 8)})`}>
            {open > 0 ? (
              <g opacity={open}>
                {Array.from({length: 9}).map((_, i) => (
                  <path key={i} d={`M 0,0 L ${Math.cos(-0.3 - i * 0.32) * 260},${Math.sin(-0.3 - i * 0.32) * 260}`} stroke={C.goldLight} strokeWidth={16} strokeLinecap="round" opacity={0.7} />
                ))}
                <g transform="translate(0,-150)">
                  <path d="M -60,0 Q 0,-40 60,0 Q 0,40 -60,0 Z" fill="#FFFFFF" stroke={C.outline} strokeWidth={5} />
                  <circle r={16} fill={C.lapis} />
                </g>
              </g>
            ) : null}
            <rect x={-140} y={0} width={280} height={150} rx={14} fill="#8A552A" stroke={C.outline} strokeWidth={STROKE} />
            <rect x={-140} y={40} width={280} height={18} fill={C.gold} />
            <g transform={`translate(-140,0) rotate(${-open * 70})`}>
              <rect x={0} y={-60} width={280} height={60} rx={14} fill="#A0652E" stroke={C.outline} strokeWidth={STROKE} />
            </g>
            <circle cx={0} cy={60} r={14} fill={C.gold} stroke={C.outline} strokeWidth={4} />
          </g>
          <g transform={`translate(0,200) scale(${pop(frame, 150)})`}>
            {/* un seul : le mot n'apparaît qu'une fois */}
            <circle r={34} fill={C.gold} stroke={C.outline} strokeWidth={STROKE} />
            <circle r={8} fill={C.outline} />
          </g>
        </Panel>
      );
    },
    // Potifar devient Poti Fera : le même homme, deux noms (sans plus de détails).
    r2: ({frame, width, height}) => (
      <Panel frame={frame} width={width} height={height}>
        <g transform={`translate(-150,40) scale(${0.8 * pop(frame, 10)})`}>
          <Courtier uid="pt-a" x={0} y={140} frame={frame} hat="band" robe="#A0452E" trim={C.goldDark} beard seed={3} lookX={0.6} />
        </g>
        <path d={`M -40,-20 L ${-40 + clamp((frame - 60) / 30) * 90},-20`} stroke={C.outline} strokeWidth={10} strokeLinecap="round" />
        {frame > 90 ? <path d="M 50,-20 l -24,-18 M 50,-20 l -24,18" stroke={C.outline} strokeWidth={10} strokeLinecap="round" /> : null}
        <g transform={`translate(160,40) scale(${0.8 * pop(frame, 100)})`}>
          <Courtier uid="pt-b" x={0} y={140} frame={frame} hat="cone" robe={C.cream} trim={C.gold} beard seed={3} lookX={-0.4} lookY={0.8} eyeOpen={0.55} mood="worried" />
        </g>
      </Panel>
    ),
  },
});

