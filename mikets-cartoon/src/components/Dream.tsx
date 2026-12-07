import React from 'react';
import {C, STROKE} from '../theme';
import {rand, wiggle} from '../lib/anim';

export const DREAM = {w: 2400, h: 2200, waterY: 1380, shoreY: 1640};

/**
 * Vache du rêve. `fat` : grasse et brillante, sinon maigre et décharnée.
 * Origine : sol sous la vache. `dir` = 1 regarde à droite.
 */
export const Cow: React.FC<{
  x: number;
  y: number;
  uid: string;
  frame: number;
  fat: boolean;
  scale?: number;
  dir?: 1 | -1;
  /** 0..1 : tête baissée pour brouter. */
  graze?: number;
  /** 0..1 : gueule grande ouverte (elle « aspire »). */
  gulp?: number;
  seed?: number;
}> = ({x, y, uid, frame, fat, scale = 1, dir = 1, graze = 0, gulp = 0, seed = 0}) => {
  const body = fat ? '#FFF6E6' : '#A89C90';
  const dark = fat ? '#8A4B2A' : '#7C7168';
  const ry = fat ? 66 : 34;
  const rx = fat ? 104 : 92;
  const top = fat ? -150 : -140;
  const tail = wiggle(frame, 2, seed) * (fat ? 18 : 6);
  const chew = graze > 0.5 ? Math.sin(frame * 0.5 + seed) * 4 : 0;
  const headRot = graze * 42 + (fat ? 0 : 14) - gulp * 20;
  return (
    <g transform={`translate(${x},${y}) scale(${scale * dir},${scale})`}>
      <ellipse cx={0} cy={4} rx={rx * 1.05} ry={14} fill="#1B2A4A" opacity={0.2} />
      {[-64, -34, 40, 70].map((lx, i) => (
        <g key={i}>
          <rect x={lx - (fat ? 13 : 8)} y={top + ry * 1.3} width={fat ? 26 : 16} height={-top - ry * 1.3 - 4} rx={8} fill={i % 2 ? body : fat ? '#EADBC0' : '#928579'} stroke={C.outline} strokeWidth={STROKE} />
          <rect x={lx - (fat ? 14 : 9)} y={-16} width={fat ? 28 : 18} height={16} rx={5} fill={dark} stroke={C.outline} strokeWidth={STROKE * 0.8} />
        </g>
      ))}
      <path d={`M ${-rx + 6},${top + ry * 0.7} q -34,10 -30,70`} fill="none" stroke={C.outline} strokeWidth={STROKE * 2.2} strokeLinecap="round" transform={`rotate(${tail} ${-rx + 6} ${top + ry * 0.7})`} />
      <clipPath id={`${uid}-body`}>
        <ellipse cx={0} cy={top + ry} rx={rx} ry={ry} />
      </clipPath>
      <ellipse cx={0} cy={top + ry} rx={rx} ry={ry} fill={body} />
      <g clipPath={`url(#${uid}-body)`}>
        {fat ? (
          <g>
            <ellipse cx={-40} cy={top + 30} rx={40} ry={30} fill={dark} />
            <ellipse cx={46} cy={top + 96} rx={34} ry={26} fill={dark} />
            <ellipse cx={-20} cy={top + 16} rx={50} ry={12} fill="#FFFFFF" opacity={0.7} />
          </g>
        ) : (
          [-50, -24, 2, 28].map((rxx) => <path key={rxx} d={`M ${rxx},${top + 6} q 10,${ry} 0,${ry * 2}`} fill="none" stroke="#6E645C" strokeWidth={6} />)
        )}
      </g>
      <ellipse cx={0} cy={top + ry} rx={rx} ry={ry} fill="none" stroke={C.outline} strokeWidth={STROKE} />
      {fat ? <ellipse cx={30} cy={top + ry * 2 - 4} rx={24} ry={15} fill="#F3A5A8" stroke={C.outline} strokeWidth={STROKE * 0.8} /> : <path d={`M ${-rx + 20},${top + 4} l 16,-14 l 18,12`} fill={body} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />}
      {/* tête */}
      <g transform={`translate(${rx - 16},${top + ry * 0.5}) rotate(${headRot}) translate(0,${chew})`}>
        <path d="M -8,-40 q -20,-34 8,-46 M 40,-42 q 18,-30 -8,-46" fill="none" stroke="#EADBC0" strokeWidth={13} strokeLinecap="round" />
        <path d="M -8,-40 q -20,-34 8,-46 M 40,-42 q 18,-30 -8,-46" fill="none" stroke={C.outline} strokeWidth={STROKE} strokeLinecap="round" opacity={0.5} />
        <ellipse cx={-24} cy={-22} rx={20} ry={11} fill={dark} stroke={C.outline} strokeWidth={STROKE} transform="rotate(-20 -24 -22)" />
        <rect x={-18} y={-48} width={fat ? 76 : 66} height={fat ? 94 : 100} rx={fat ? 34 : 24} fill={body} stroke={C.outline} strokeWidth={STROKE} />
        <rect x={-10} y={fat ? 6 : 12} width={fat ? 62 : 52} height={42 + gulp * 26} rx={20} fill="#F3A5A8" stroke={C.outline} strokeWidth={STROKE} />
        {gulp > 0.1 ? <ellipse cx={20} cy={34 + gulp * 12} rx={18} ry={6 + gulp * 18} fill={C.mouth} /> : <path d="M 8,22 l 0,6 M 32,22 l 0,6" stroke={C.outline} strokeWidth={5} strokeLinecap="round" />}
        {fat ? (
          <path d="M 14,-18 q 9,-10 18,0" fill="none" stroke={C.outline} strokeWidth={5} strokeLinecap="round" />
        ) : (
          <g>
            <circle cx={22} cy={-16} r={11} fill={C.white} stroke={C.outline} strokeWidth={4} />
            <circle cx={25} cy={-13} r={5} fill="#1B0F0A" />
            <path d="M 8,-30 l 28,6" stroke={C.outline} strokeWidth={5} strokeLinecap="round" />
          </g>
        )}
      </g>
    </g>
  );
};

/** Tige portant sept épis. `dry` : épis gris, secs, vides. Origine : pied de la tige. */
export const Stalk: React.FC<{x: number; y: number; frame: number; dry: boolean; grow?: number; scale?: number; seed?: number; gulp?: number}> = ({
  x,
  y,
  frame,
  dry,
  grow = 1,
  scale = 1,
  seed = 0,
  gulp = 0,
}) => {
  const sway = wiggle(frame, dry ? 2.6 : 1.1, seed) * (dry ? 2.5 : 5) + gulp * (dry ? 14 : 0);
  const fill = dry ? '#A39A8C' : C.gold;
  const light = dry ? '#C2BAAD' : C.goldLight;
  const stem = dry ? '#8A8072' : '#7FB04A';
  const ears = [
    [0, -720, 0],
    [-1, -610, -34],
    [1, -560, 34],
    [-1, -470, -40],
    [1, -420, 40],
    [-1, -330, -44],
    [1, -280, 44],
  ];
  return (
    <g transform={`translate(${x},${y}) scale(${scale}) rotate(${sway}) scale(1,${grow})`}>
      <path d="M 0,0 Q 14,-360 0,-640" fill="none" stroke={C.outline} strokeWidth={22} strokeLinecap="round" />
      <path d="M 0,0 Q 14,-360 0,-640" fill="none" stroke={stem} strokeWidth={13} strokeLinecap="round" />
      <path d="M 4,-120 Q 90,-170 130,-90 Q 70,-110 4,-80 Z" fill={stem} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
      {ears.map(([side, ey, rot], i) => (
        <g key={i} transform={`translate(${(side as number) * 10},${ey}) rotate(${(rot as number) + wiggle(frame, 1.5, seed + i) * 4}) scale(${grow > 0.6 ? Math.min(1, (grow - 0.6) / 0.4 + i * 0.0) : 0})`}>
          {[-16, 0, 16].map((ax) => (
            <path key={ax} d={`M ${ax * 0.4},-90 L ${ax * 1.6},-178`} stroke={dry ? '#8A8072' : C.goldDark} strokeWidth={4} strokeLinecap="round" />
          ))}
          <path d="M 0,10 C -40,-10 -42,-80 0,-120 C 42,-80 40,-10 0,10 Z" fill={fill} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
          {dry ? (
            <path d="M -6,-96 l 10,22 l -12,20 l 12,22 M 12,-40 l -8,18" fill="none" stroke="#6E645C" strokeWidth={4} strokeLinecap="round" />
          ) : (
            [-88, -62, -36, -10].map((gy) => (
              <g key={gy}>
                <ellipse cx={-13} cy={gy} rx={11} ry={13} fill={light} stroke={C.goldDark} strokeWidth={3} />
                <ellipse cx={13} cy={gy} rx={11} ry={13} fill={light} stroke={C.goldDark} strokeWidth={3} />
              </g>
            ))
          )}
        </g>
      ))}
    </g>
  );
};

/** Décor des rêves : le Nil dans une lumière bleutée. `field` : champ de blé au premier plan. */
export const DreamWorld: React.FC<{frame: number; field?: boolean; wind?: number}> = ({frame, field = false, wind = 0}) => {
  const {w, h, waterY, shoreY} = DREAM;
  return (
    <g>
      <defs>
        <linearGradient id="dr-sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#2A2F7A" />
          <stop offset="0.55" stopColor="#5B7FD0" />
          <stop offset="1" stopColor="#BFE3F2" />
        </linearGradient>
        <linearGradient id="dr-water" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#7FD3E6" />
          <stop offset="1" stopColor="#2B7FC4" />
        </linearGradient>
        <linearGradient id="dr-bank" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={field ? '#E9C766' : '#8FCB6B'} />
          <stop offset="1" stopColor={field ? '#C99A3C' : '#4E9A56'} />
        </linearGradient>
        <radialGradient id="dr-moon">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity={0.95} />
          <stop offset="0.5" stopColor="#E6F0FF" stopOpacity={0.5} />
          <stop offset="1" stopColor="#E6F0FF" stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect width={w} height={h} fill="url(#dr-sky)" />
      <circle cx={1200} cy={620} r={520} fill="url(#dr-moon)" />
      <circle cx={1200} cy={620} r={150} fill="#FFFDF0" opacity={0.9} />
      {Array.from({length: 60}).map((_, i) => (
        <circle key={i} cx={rand(i) * w} cy={rand(i + 9) * 1000} r={2 + rand(i + 4) * 4} fill="#FFFFFF" opacity={0.35 + 0.4 * Math.sin(frame * 0.08 + i)} />
      ))}
      {/* volutes de rêve */}
      {[0, 1, 2, 3].map((i) => (
        <path key={i} d={`M ${-200 + i * 700 + Math.sin(frame * 0.02 + i) * 60},${300 + i * 150} q 180,-120 360,0 t 360,0`} fill="none" stroke="#FFFFFF" strokeWidth={26} strokeLinecap="round" opacity={0.12} />
      ))}
      {/* rive lointaine */}
      <path d={`M 0,${waterY} L 0,${waterY - 60} Q 400,${waterY - 130} 800,${waterY - 70} T 1600,${waterY - 80} T ${w},${waterY - 60} L ${w},${waterY} Z`} fill="#3E5FA8" />
      <path d={`M 300,${waterY - 80} l 150,-190 l 150,190 Z M 520,${waterY - 80} l 110,-140 l 110,140 Z`} fill="#34518F" />
      {[1500, 1700, 2050].map((px, i) => (
        <g key={i} transform={`translate(${px},${waterY - 70}) rotate(${wiggle(frame, 0.8, i) * 2 + wind * 8})`}>
          <path d="M 0,0 Q 10,-90 0,-180" fill="none" stroke="#2B3F78" strokeWidth={14} strokeLinecap="round" />
          {[-70, -35, 0, 35, 70].map((a) => (
            <path key={a} transform={`translate(0,-180) rotate(${a})`} d="M 0,0 Q 30,-50 0,-110 Q -14,-50 0,0 Z" fill="#2B3F78" />
          ))}
        </g>
      ))}
      {/* le Nil */}
      <rect x={0} y={waterY} width={w} height={shoreY - waterY + 20} fill="url(#dr-water)" />
      {Array.from({length: 16}).map((_, i) => (
        <path key={i} d={`M ${((i * 190 + frame * (0.6 + (i % 3) * 0.3)) % (w + 300)) - 150},${waterY + 30 + (i % 5) * 46} q 30,-14 60,0 t 60,0`} fill="none" stroke="#FFFFFF" strokeWidth={6} strokeLinecap="round" opacity={0.45} />
      ))}
      {/* berge */}
      <path d={`M 0,${shoreY + 10} Q 600,${shoreY - 30} 1200,${shoreY + 6} T ${w},${shoreY} L ${w},${h} L 0,${h} Z`} fill="url(#dr-bank)" stroke={C.outline} strokeWidth={STROKE} />
      {/* roseaux */}
      {Array.from({length: 26}).map((_, i) => {
        const rx = 30 + i * 94 + rand(i) * 40;
        const hh = 120 + rand(i + 2) * 110;
        return (
          <g key={i} transform={`translate(${rx},${shoreY + 16 + rand(i + 7) * 20}) rotate(${wiggle(frame, 1.2, i) * 4 + wind * 16})`}>
            <path d={`M 0,0 Q 6,${-hh / 2} 0,${-hh}`} fill="none" stroke="#3E8A4E" strokeWidth={8} strokeLinecap="round" />
            <ellipse cx={0} cy={-hh - 16} rx={8} ry={22} fill="#7A4A26" stroke={C.outline} strokeWidth={3} />
          </g>
        );
      })}
      {Array.from({length: 40}).map((_, i) => (
        <path key={i} transform={`translate(${rand(i + 30) * w},${shoreY + 90 + rand(i + 60) * 460}) rotate(${wiggle(frame, 1.4, i) * 6 + wind * 20})`} d="M -10,0 Q -6,-26 -16,-44 M 0,0 Q 2,-34 0,-56 M 10,0 Q 8,-26 18,-42" fill="none" stroke={field ? '#B8862E' : '#3E8A4E'} strokeWidth={6} strokeLinecap="round" opacity={0.7} />
      ))}
      {/* vent d'est */}
      {wind > 0
        ? Array.from({length: 9}).map((_, i) => (
            <path key={i} d={`M ${w - ((frame * 34 + i * 330) % (w + 600))},${700 + i * 130} q -120,-40 -240,0 t -240,0`} fill="none" stroke="#FFFFFF" strokeWidth={12} strokeLinecap="round" opacity={0.5 * wind} />
          ))
        : null}
    </g>
  );
};

/** Bord flou et bleuté de la « bulle de rêve » (calque plein écran). */
export const DreamVignette: React.FC<{amount: number}> = ({amount}) => (
  <div
    style={{
      position: 'absolute',
      inset: 0,
      opacity: amount,
      background: 'radial-gradient(ellipse at center, rgba(200,225,255,0) 52%, rgba(190,215,255,0.55) 78%, rgba(235,244,255,0.95) 100%)',
    }}
  />
);
