import React from 'react';
import {C, STROKE} from '../theme';
import {blink, ease} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {cueFrame} from '../lib/words';
import {RachiBust} from '../components/RachiMedallion';
import {Yossef} from '../components/Yossef';
import {Flash, Panel, Tag, Thought, pop, shots, voice} from '../scenes/common';
import {FAMILY, Hebrew, Member} from './characters';
import {Family, Placed, talk} from './common';
import {Chest, Donkey, GiftPot} from './props';
import {Canaan, DesertRoad, W4} from './sets';
import {BN, FL, NINE, YK} from './E4S05';

// ÉPISODE 4 — SCÈNE 11 : le départ, la leçon, et Yossef qui attend (43, 15).

const TEN: Member[] = [...NINE, 'binyamin'];
const RY = 1880; // sol de la route

/** Silhouette d'un voyageur, au loin. */
const Traveller: React.FC<{x: number; y: number; s: number; phase: number}> = ({x, y, s, phase}) => {
  const bob = Math.abs(Math.sin(phase)) * 4;
  const sw = Math.sin(phase) * 14;
  return (
    <g transform={`translate(${x},${y - bob}) scale(${s})`} fill="#5A3A2A">
      <path d={`M -6,0 L ${-8 - sw * 0.4},-60 L ${8 + sw * 0.4},-60 L 6,0 Z`} />
      <path d="M -26,-60 Q -30,-150 0,-160 Q 30,-150 26,-60 Z" />
      <circle cx={0} cy={-180} r={24} />
      <path d="M -34,-40 L -40,-210" stroke="#5A3A2A" strokeWidth={7} strokeLinecap="round" />
    </g>
  );
};

/** La fenêtre du palais de Yossef, et le désert au soleil couchant. */
const PalaceWindow: React.FC<{frame: number; travel: number; look: number}> = ({frame, travel, look}) => (
  <g>
    <defs>
      <linearGradient id="pw-sky" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor="#4A2E78" />
        <stop offset="1" stopColor="#FF9E5A" />
      </linearGradient>
      <clipPath id="pw-win">
        <path d="M 420,1500 L 420,920 Q 650,640 880,920 L 880,1500 Z" />
      </clipPath>
    </defs>
    <rect width={2400} height={2200} fill="url(#pw-sky)" />
    <circle cx={1900} cy={1150} r={130} fill="#FF8A3A" />
    <g transform="translate(0,1250)">
      {[[1700, 220], [1930, 160], [2120, 120]].map(([px, ph], i) => (
        <path key={i} d={`M ${px - ph},0 L ${px},${-ph} L ${px + ph},0 Z`} fill="#D9A86A" stroke={C.outline} strokeWidth={STROKE * 0.6} />
      ))}
    </g>
    <path d="M 1000,1250 Q 1700,1180 2400,1250 L 2400,2200 L 1000,2200 Z" fill="#E8B878" stroke={C.outline} strokeWidth={STROKE} />
    {/* la caravane au loin */}
    {Array.from({length: 10}).map((_, i) => (
      <Traveller key={i} x={2500 - travel * 700 + i * 60} y={1330 + (i % 2) * 10} s={0.45} phase={frame * 0.18 + i * 0.7} />
    ))}
    {/* le mur du palais */}
    <rect x={0} y={0} width={1150} height={2200} fill="#E8CFA0" />
    {Array.from({length: 22}).map((_, r) => (
      <path key={r} d={`M 0,${r * 100} L 1150,${r * 100}`} stroke="#CDAF78" strokeWidth={5} />
    ))}
    <path d="M 1150,0 L 1150,2200" stroke={C.outline} strokeWidth={STROKE * 1.4} />
    <rect x={1100} y={0} width={50} height={2200} fill="#C9A86A" />
    {/* l'intérieur, et Yossef à la fenêtre */}
    <g clipPath="url(#pw-win)">
      <rect x={400} y={600} width={520} height={1000} fill="#3A2440" />
      <circle cx={650} cy={1100} r={300} fill="#FFB25E" opacity={0.18} />
      <Yossef x={620} y={1660} scale={1.35} frame={frame} pose={{royal: true, collar: 1, ring: true, mood: 'smile', lookX: look, lookY: -0.1, eyeOpen: blink(frame, 1), nearArm: [-30, -60], farArm: [-6, -8], head: -2}} />
    </g>
    <path d="M 420,1500 L 420,920 Q 650,640 880,920 L 880,1500" fill="none" stroke={C.outline} strokeWidth={STROKE * 1.6} />
    <path d="M 400,920 Q 650,600 900,920" fill="none" stroke={C.gold} strokeWidth={22} />
    <rect x={380} y={1490} width={540} height={60} rx={10} fill="#D9B77A" stroke={C.outline} strokeWidth={STROKE} />
    <path d="M 440,1490 L 440,1520 M 860,1490 L 860,1520" stroke={C.lapis} strokeWidth={14} />
  </g>
);

export const E4S11 = makeScene({
  id: 'E4S11',
  world: W4,
  bg: '#1E0F24',
  steps: [
    {id: 'charge', kind: 'action', frames: 60},
    {id: 'n1', kind: 'line', audio: 'e4s11_01_narrateur', tail: 30},
    {id: 'r1', kind: 'rachi', audio: 'e4s11_02_rachi', side: 'left'},
    {id: 'route', kind: 'action', frames: 40},
    {id: 'l3', kind: 'line', audio: 'e4s11_03_rachi', tail: 16},
    {id: 'l4', kind: 'line', audio: 'e4s11_04_rachi', tail: 30},
    {id: 'n2', kind: 'line', audio: 'e4s11_05_narrateur', tail: 10},
    {id: 'fenetre', kind: 'action', frames: 170},
  ],
  camera: (m) =>
    shots(
      [
        [0, 'depart'],
        [m.at('n1') + 40, 'depart'],
        [m.at('n1') + 120, 'yaakov'],
        [m.at('route') - 1, 'yaakov'],
        [m.at('route'), 'route'],
        [m.at('n2') - 1, 'route'],
        [m.at('n2') + 60, 'routeLarge'],
        [m.at('fenetre') - 1, 'routeLarge'],
        [m.at('fenetre'), 'fenetre'],
        [m.end, 'fenetrePres'],
      ],
      {
        depart: {l: [1200, 1450, 2400], p: [1300, 1500, 1237]},
        yaakov: {l: [1650, 1600, 1300], p: [1760, 1620, 820]},
        route: {l: [1150, 1550, 2300], p: [900, 1550, 1237]},
        routeLarge: {l: [1200, 1300, 2400], p: [1300, 1400, 1237]},
        fenetre: {l: [1150, 1250, 2300], p: [800, 1250, 1237]},
        fenetrePres: {l: [1000, 1250, 1800], p: [760, 1250, 1100]},
      },
    ),
  render: (c) => {
    const {s} = c;
    const N1 = c.at('n1');
    const R = c.at('route');
    const N2 = c.at('n2');
    const F = c.at('fenetre');
    if (s >= F) {
      return <PalaceWindow frame={s} travel={ease(s, F, c.end, 0, 1)} look={ease(s, F + 30, F + 70, 0.3, 0.95)} />;
    }
    if (s >= R) {
      // sur la route : Rachi au bord du chemin, la caravane passe
      const v = voice(c, ['l3', 'l4']);
      const walk = ease(s, R, N2 + 150, 0, 1, (t) => t);
      const leave = ease(s, N2 - 10, N2 + 30, 0, 1);
      const rx = c.portrait ? 520 : 420;
      const think = c.speaking('l4') ? pop(s, c.at('l4') + 10) : 0;
      const list: Placed[] = TEN.map((who, i) => {
        const yeh = who === 'yehouda';
        const bin = who === 'binyamin';
        const row = i % 2;
        return {
          who,
          x: 950 + walk * 1700 - i * 130 + (bin ? 1060 : 0) + (yeh ? 120 : 0) + row * 30,
          y: RY + row * 60 + (bin || yeh ? 90 : 0),
          s: 0.8,
          pose: {
            walk: 1,
            walkPhase: s * 0.25 + i,
            mood: 'neutral',
            lookX: yeh ? 0.4 : 0.8,
            eyeOpen: blink(s, i),
            ...(yeh ? {farArm: [40, 10] as [number, number], mood: 'smile' as const} : {}),
            ...(bin ? {nearArm: [-40, 10] as [number, number]} : {}),
          },
        };
      });
      return (
        <g>
          <DesertRoad frame={s} dawn={0.4 - walk * 0.4} egypt={ease(s, N2, N2 + 80, 0, 1)} />
          <Donkey x={800 + walk * 1700} y={RY + 40} scale={0.75} frame={s} walk={1} phase={s * 0.25} load />
          <Family c={c} list={list} />
          {leave < 1 ? (
            <g transform={`translate(${rx},${1820 + leave * 900 + ease(s, R, R + 24, 500, 0)}) scale(1.4)`}>
              <RachiBust frame={c.frame} open={v.m} speaking={v.on} lookX={c.speaking('l3') ? 0.8 : 0.3} />
            </g>
          ) : null}
          <Thought x={rx + 330} y={1180} r={200} scale={think} tailTo={[rx + 120, 1500]} uid="yk">
            <rect x={-200} y={-200} width={400} height={400} fill="#FFE9A8" />
            <g transform="translate(-20,170) scale(0.5)">
              <Hebrew x={0} y={0} uid="th-y" frame={s} dir={-1} look={FAMILY.yaakov} pose={{nearArm: [-150, -30], farArm: [-140, -30], lookY: -0.8, eyeOpen: 0.3}} />
            </g>
            <g transform="translate(110,120) scale(0.45)">
              <Chest x={0} y={0} open={1} />
            </g>
          </Thought>
        </g>
      );
    }
    // à l'aube, devant la tente : chargement, puis départ
    const go = ease(s, N1 + 20, N1 + 200, 0, 1, (t) => t * t);
    const walking = s > N1 + 20;
    const list: Placed[] = TEN.map((who, i) => {
      const bin = who === 'binyamin';
      const yeh = who === 'yehouda';
      const x0 = bin ? 1450 : yeh ? 1290 : 200 + i * 130;
      const y0 = FL + (i % 2) * 90 + (bin || yeh ? 120 : 0);
      return {
        who,
        x: x0 - go * 1800,
        y: y0,
        s: 0.9,
        dir: walking ? -1 : 1,
        pose: talk(c, [], {
          walk: walking ? 1 : 0,
          walkPhase: s * 0.25 + i,
          mood: bin ? 'worried' : 'neutral',
          lookX: walking ? 0.6 : 0.8,
          eyeOpen: blink(s, i),
          ...(yeh ? {farArm: [40, 10] as [number, number]} : {}),
          ...(bin ? {nearArm: [-40, 10] as [number, number], head: walking ? -6 : 0} : {}),
        }, i),
      };
    });
    const wave = s > N1 + 60 ? Math.sin(s * 0.15) * 20 : 0;
    return (
      <g>
        <Canaan frame={s} time={-1 + ease(s, 0, N1 + 200, 0, 0.6)} dry={0.95} />
        <Donkey x={900 - go * 1800} y={FL + 90} scale={0.85} frame={s} walk={walking ? 1 : 0} phase={s * 0.25} dir={walking ? -1 : 1} load />
        <g transform={`translate(${900 - go * 1800},${FL - 150}) scale(0.5)`}>
          <Chest x={0} y={0} open={0} />
          <GiftPot x={-60} y={-110} s={0.8} color="#F2C14E" />
        </g>
        <Family c={c} list={list} />
        <Hebrew
          x={YK.x}
          y={YK.y}
          uid="yaakov"
          frame={s}
          dir={-1}
          look={FAMILY.yaakov}
          pose={{staff: true, mood: 'worried', brow: 'sad', lookX: 0.8, eyeOpen: blink(s, 40), tears: s > N1 + 100 ? 0.8 : 0, nearArm: s > N1 + 60 ? [-130 + wave, -40] : [4, 6]}}
        />
      </g>
    );
  },
  overlay: (c) => (
    <>
      <Flash amount={ease(c.s, 0, 14, 1, 0)} color="#1E0F24" />
      <Flash amount={ease(c.s, c.at('route') - 8, c.at('route'), 0, 1) * ease(c.s, c.at('route'), c.at('route') + 10, 1, 0)} color="#FFF8DC" />
      <Flash amount={ease(c.s, c.at('fenetre') - 8, c.at('fenetre'), 0, 1) * ease(c.s, c.at('fenetre'), c.at('fenetre') + 12, 1, 0)} color="#1E0F24" />
      <Tag c={c} text="Yossef" wx={650} wy={1000} at={c.at('fenetre') + 30} duration={70} />
      <Flash amount={ease(c.s, c.end - 50, c.end - 4, 0, 1)} color="#000000" />
    </>
  ),
  rachiExtra: {
    // un objet, on le prend dans la main ; une personne, on la conduit avec des paroles
    r1: ({frame, width, height}) => {
      const p = cueFrame('e4s11_02_rachi', 'personne', 1);
      const o = cueFrame('e4s11_02_rachi', 'objet', 1);
      return (
        <Panel frame={frame} width={width} height={height}>
          <g opacity={ease(frame, o - 15, o, 1, 0)} transform={`scale(${pop(frame, 10)})`}>
            <rect x={-150} y={-110} width={300} height={220} rx={20} fill="#FBF3E0" stroke={C.outline} strokeWidth={6} />
            <rect x={-170} y={-130} width={40} height={260} rx={18} fill="#B8A27A" stroke={C.outline} strokeWidth={6} />
            <rect x={130} y={-130} width={40} height={260} rx={18} fill="#B8A27A" stroke={C.outline} strokeWidth={6} />
            <text y={20} textAnchor="middle" fontSize={64} fontWeight={800} fontFamily="Fredoka, sans-serif" fill="#5A3A1E">Targoum</text>
          </g>
          <g transform={`translate(-150,150) scale(${pop(frame, cueFrame('e4s11_02_rachi', 'objet', 1)) * 0.42})`}>
            <Hebrew x={0} y={0} uid="r1a" frame={frame} look={FAMILY.reouven} pose={{nearArm: [-70, -50], held: <GiftPot x={0} y={20} s={0.9} color="#F2C14E" />}} />
          </g>
          <g transform={`translate(130,150) scale(${pop(frame, p)})`}>
            <g transform="scale(0.42)">
              <Hebrew x={0} y={0} uid="r1b" frame={frame} look={FAMILY.yehouda} pose={{mood: 'smile', mouth: Math.abs(Math.sin(frame * 0.3)) * 0.6, nearArm: [-60, -40]}} />
            </g>
            <g transform="translate(110,10) scale(0.36)">
              <Hebrew x={0} y={0} uid="r1c" frame={frame} dir={-1} look={FAMILY.binyamin} pose={{mood: 'smile'}} />
            </g>
            <g transform="translate(40,-240)">
              <path d="M -60,-40 L 60,-40 Q 80,-40 80,-20 L 80,20 Q 80,40 60,40 L 0,40 L -20,64 L -20,40 L -60,40 Q -80,40 -80,20 L -80,-20 Q -80,-40 -60,-40 Z" fill="#FFFFFF" stroke={C.outline} strokeWidth={5} />
              {[-30, 0, 30].map((dx) => <circle key={dx} cx={dx} cy={0} r={8} fill={C.outline} />)}
            </g>
          </g>
        </Panel>
      );
    },
  },
});
