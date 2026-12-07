import React from 'react';
import {interpolateColors} from 'remotion';
import {C, STROKE} from '../theme';
import {rand, wiggle} from '../lib/anim';

export const LAND = {w: 2400, h: 2200, horizon: 1150};

const mix = (t: number, a: string, b: string) => interpolateColors(t, [0, 1], [a, b]);

/** Grenier à blé (silo en forme de ruche). Origine : base. */
export const Granary: React.FC<{x: number; y: number; scale?: number; pop?: number; full?: boolean}> = ({x, y, scale = 1, pop = 1, full = false}) => (
  <g transform={`translate(${x},${y}) scale(${scale * pop})`}>
    <path d="M -70,0 L -70,-90 Q -70,-190 0,-200 Q 70,-190 70,-90 L 70,0 Z" fill={C.sandLight} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
    <path d="M 20,-196 Q 68,-180 68,-90 L 68,-2 L 30,-2 Z" fill={C.sandDark} opacity={0.45} />
    <path d="M -22,0 L -22,-50 Q 0,-74 22,-50 L 22,0 Z" fill="#6E3F1E" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
    <rect x={-16} y={-150} width={32} height={30} rx={8} fill={full ? C.gold : '#6E3F1E'} stroke={C.outline} strokeWidth={STROKE * 0.8} />
    {full ? <path d="M -30,-200 Q 0,-236 30,-200 Z" fill={C.gold} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" /> : null}
  </g>
);

export const Sack: React.FC<{x: number; y: number; scale?: number; pop?: number}> = ({x, y, scale = 1, pop = 1}) => (
  <g transform={`translate(${x},${y}) scale(${scale * pop})`}>
    <path d="M -26,0 Q -36,-40 -14,-56 L 14,-56 Q 36,-40 26,0 Z" fill="#D9B77A" stroke={C.outline} strokeWidth={STROKE * 0.9} strokeLinejoin="round" />
    <path d="M -14,-56 Q 0,-76 14,-56 Z" fill="#C49A55" stroke={C.outline} strokeWidth={STROKE * 0.9} strokeLinejoin="round" />
    <path d="M -12,-50 L 12,-50" stroke="#8A552A" strokeWidth={5} strokeLinecap="round" />
  </g>
);

/**
 * Grand paysage d'Égypte. `abundance` 1 = champs d'or, 0 = famine (gris, craquelé).
 * `sunset` 0..1 : coucher de soleil. `granaries` 0..1 : greniers pleins au bord du Nil.
 */
export const EgyptLand: React.FC<{frame: number; abundance: number; sunset?: number; granaries?: number}> = ({frame, abundance, sunset = 0, granaries = 0}) => {
  const {w, h, horizon} = LAND;
  const dry = 1 - abundance;
  const skyTop = mix(sunset, mix(dry, '#3F8FE0', '#8E96A0'), '#5B3A8A');
  const skyBot = mix(sunset, mix(dry, '#CFEFFF', '#C9C2B4'), '#FFB25E');
  const field1 = mix(dry, mix(sunset, '#F5C63A', '#E89A32'), '#A69C8E');
  const field2 = mix(dry, mix(sunset, '#E3A927', '#C9762A'), '#8A8177');
  const green = mix(dry, mix(sunset, '#6FBF5A', '#7A8A3E'), '#857C70');
  const water = mix(dry, mix(sunset, '#3FA8E6', '#F08A5A'), '#7F95A6');
  const sun = mix(sunset, mix(dry, '#FFE45C', '#E6E0D0'), '#FF7A3A');
  const sunY = 520 + sunset * 520;
  return (
    <g>
      <defs>
        <linearGradient id="eg-sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={skyTop} />
          <stop offset="1" stopColor={skyBot} />
        </linearGradient>
        <radialGradient id="eg-sun">
          <stop offset="0" stopColor={sun} stopOpacity={0.9} />
          <stop offset="1" stopColor={sun} stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect width={w} height={horizon + 10} fill="url(#eg-sky)" />
      <circle cx={1500} cy={sunY} r={460} fill="url(#eg-sun)" opacity={0.7 - dry * 0.3} />
      <circle cx={1500} cy={sunY} r={130} fill={sun} />
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(${((i * 900 + frame * 0.5) % (w + 500)) - 250},${260 + i * 150})`} opacity={0.85 - sunset * 0.3}>
          <ellipse cx={0} cy={0} rx={150} ry={44} fill="#FFFFFF" />
          <ellipse cx={-70} cy={-30} rx={80} ry={44} fill="#FFFFFF" />
          <ellipse cx={60} cy={-36} rx={96} ry={52} fill="#FFFFFF" />
        </g>
      ))}
      {/* pyramides au loin */}
      {[[420, 380], [760, 270], [1010, 190]].map(([px, ph], i) => (
        <g key={i}>
          <path d={`M ${px - ph * 0.8},${horizon} L ${px},${horizon - ph} L ${px + ph * 0.8},${horizon} Z`} fill={mix(sunset, mix(dry, '#EBCB86', '#B5AC9C'), '#B0603A')} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
          <path d={`M ${px},${horizon - ph} L ${px + ph * 0.8},${horizon} L ${px + ph * 0.2},${horizon} Z`} fill="#3A2218" opacity={0.18} />
        </g>
      ))}
      {/* terres */}
      <rect x={0} y={horizon} width={w} height={h - horizon} fill={field2} />
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={`M 0,${horizon + 60 + i * 200} Q 600,${horizon + i * 200 - 10} 1200,${horizon + 70 + i * 200} T ${w},${horizon + 50 + i * 200} L ${w},${horizon + 270 + i * 200} L 0,${horizon + 270 + i * 200} Z`} fill={i % 2 ? field2 : field1} stroke={C.outline} strokeWidth={STROKE * 0.6} opacity={0.95} />
      ))}
      {/* le Nil */}
      <path d={`M 1370,${horizon} C 1500,${horizon + 250} 900,${horizon + 480} 1100,${horizon + 760} C 1250,${horizon + 950} 1500,${h - 60} 1300,${h} L ${1900 - dry * 260},${h} C ${2000 - dry * 260},${h - 120} ${1560 - dry * 120},${horizon + 900} ${1420 - dry * 90},${horizon + 730} C ${1230 - dry * 60},${horizon + 480} 1700,${horizon + 250} 1440,${horizon} Z`} fill={water} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
      <path d={`M 1230,${horizon + 600} q 40,-16 80,0 M 1380,${horizon + 900} q 50,-18 100,0 M 1340,${horizon + 260} q 30,-12 60,0`} fill="none" stroke="#FFFFFF" strokeWidth={7} strokeLinecap="round" opacity={0.5} />
      {/* blé qui ondule (disparaît avec la famine) */}
      {abundance > 0.05
        ? Array.from({length: 150}).map((_, i) => {
            const px = rand(i) * w;
            const py = horizon + 90 + rand(i + 200) * 950;
            const sc = 0.5 + ((py - horizon) / 1000) * 0.9;
            return (
              <g key={i} transform={`translate(${px},${py}) scale(${sc * abundance}) rotate(${wiggle(frame, 1.6, i) * 7})`}>
                <path d="M 0,0 L 0,-58" stroke={green} strokeWidth={6} strokeLinecap="round" />
                <ellipse cx={0} cy={-70} rx={9} ry={20} fill={C.goldLight} stroke={C.goldDark} strokeWidth={3} />
              </g>
            );
          })
        : null}
      {/* craquelures de la famine */}
      {dry > 0.05
        ? Array.from({length: 46}).map((_, i) => {
            const px = rand(i + 500) * w;
            const py = horizon + 100 + rand(i + 700) * 980;
            return <path key={i} d={`M ${px},${py} l 40,24 l -16,34 l 44,22 M ${px + 40},${py + 24} l 50,-18`} fill="none" stroke="#4A423A" strokeWidth={5} strokeLinecap="round" opacity={0.6 * dry} />;
          })
        : null}
      {/* palmiers */}
      {[[210, 240, 1.0], [1960, 300, 1.15], [2240, 520, 1.4], [120, 640, 1.5]].map(([px, py, sc], i) => (
        <g key={i} transform={`translate(${px},${horizon + py}) scale(${sc}) rotate(${wiggle(frame, 0.8, i) * 2})`}>
          <path d="M 0,0 Q 16,-120 0,-240" fill="none" stroke={C.outline} strokeWidth={26} strokeLinecap="round" />
          <path d="M 0,0 Q 16,-120 0,-240" fill="none" stroke={mix(dry, '#A8703A', '#857563')} strokeWidth={17} strokeLinecap="round" />
          {[-100, -60, -20, 20, 60, 100].map((a) => (
            <path key={a} transform={`translate(0,-240) rotate(${a + dry * (a > 0 ? 34 : -34)})`} d="M 0,0 Q 40,-70 0,-150 Q -18,-70 0,0 Z" fill={green} stroke={C.outline} strokeWidth={STROKE * 0.8} strokeLinejoin="round" />
          ))}
        </g>
      ))}
      {/* maisons et étals du marché */}
      {[[560, 330, 1], [800, 360, 1.1], [2080, 720, 1.5]].map(([px, py, sc], i) => (
        <g key={i} transform={`translate(${px},${horizon + py}) scale(${sc})`}>
          <rect x={-70} y={-110} width={140} height={110} rx={8} fill={mix(dry, '#F3DDB0', '#CFC6B6')} stroke={C.outline} strokeWidth={STROKE} />
          <rect x={-18} y={-58} width={36} height={58} rx={6} fill="#6E3F1E" stroke={C.outline} strokeWidth={STROKE * 0.8} />
          <path d="M -84,-110 L 84,-110 L 96,-76 L -96,-76 Z" fill={mix(dry, i % 2 ? C.red : C.turquoise, '#9A9186')} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
        </g>
      ))}
      {/* greniers pleins au bord du Nil */}
      {granaries > 0
        ? [[640, 760, 1.5], [860, 800, 1.7], [400, 840, 1.8], [1780, 640, 1.4], [1980, 900, 1.9]].map(([px, py, sc], i) => {
            const p = Math.max(0, Math.min(1, granaries * 5 - i));
            return <Granary key={i} x={px as number} y={horizon + (py as number)} scale={sc as number} pop={p} full />;
          })
        : null}
    </g>
  );
};

/** Grand sablier doré. `sand` 0..1 : part du sable déjà tombée. `flip` : rotation en degrés. */
export const Hourglass: React.FC<{x: number; y: number; scale?: number; sand: number; flip?: number; frame: number}> = ({x, y, scale = 1, sand, flip = 0, frame}) => (
  <g transform={`translate(${x},${y}) scale(${scale}) rotate(${flip})`}>
    <clipPath id="hg-top">
      <path d="M -92,-200 L 92,-200 Q 92,-90 12,-8 L -12,-8 Q -92,-90 -92,-200 Z" />
    </clipPath>
    <clipPath id="hg-bot">
      <path d="M -92,200 L 92,200 Q 92,90 12,8 L -12,8 Q -92,90 -92,200 Z" />
    </clipPath>
    <path d="M -92,-200 L 92,-200 Q 92,-90 12,-8 L 12,8 Q 92,90 92,200 L -92,200 Q -92,90 -12,8 L -12,-8 Q -92,-90 -92,-200 Z" fill="#DDF3FF" opacity={0.75} />
    <rect x={-100} y={-200 + 190 * sand} width={200} height={200} fill={C.gold} clipPath="url(#hg-top)" />
    <rect x={-100} y={200 - 150 * sand} width={200} height={200} fill={C.gold} clipPath="url(#hg-bot)" />
    {sand > 0.01 && sand < 0.99 ? <path d="M 0,-8 L 0,196" stroke={C.gold} strokeWidth={8 + Math.sin(frame * 0.9) * 2} strokeDasharray="14 6" strokeDashoffset={-frame * 9} /> : null}
    <path d="M -92,-200 L 92,-200 Q 92,-90 12,-8 L 12,8 Q 92,90 92,200 L -92,200 Q -92,90 -12,8 L -12,-8 Q -92,-90 -92,-200 Z" fill="none" stroke={C.outline} strokeWidth={STROKE * 1.3} strokeLinejoin="round" />
    {[-1, 1].map((sg) => (
      <g key={sg}>
        <rect x={-124} y={sg === -1 ? -238 : 200} width={248} height={38} rx={14} fill={C.goldDark} stroke={C.outline} strokeWidth={STROKE * 1.3} />
        <rect x={sg * 108 - 9} y={-200} width={18} height={400} fill={C.goldDark} stroke={C.outline} strokeWidth={STROKE} />
      </g>
    ))}
  </g>
);
