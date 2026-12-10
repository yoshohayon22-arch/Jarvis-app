import React from 'react';
import {C, STROKE} from '../theme';

// Petites icônes pour les panneaux de Rachi (épisode 4, scènes 7 à 11).

/** Chameau stylisé (vu de profil, tourné vers la droite). Origine : sol, sous le ventre. */
export const Camel: React.FC<{x: number; y: number; s?: number; drink?: number}> = ({x, y, s = 1, drink = 0}) => (
  <g transform={`translate(${x},${y}) scale(${s})`}>
    {[-70, -40, 40, 70].map((lx, i) => (
      <path key={i} d={`M ${lx},-90 L ${lx + (i % 2 ? 4 : -4)},0`} stroke={C.outline} strokeWidth={22} strokeLinecap="round" />
    ))}
    {[-70, -40, 40, 70].map((lx, i) => (
      <path key={`f${i}`} d={`M ${lx},-90 L ${lx + (i % 2 ? 4 : -4)},0`} stroke="#D7A85E" strokeWidth={13} strokeLinecap="round" />
    ))}
    <path d="M -110,-90 Q -110,-150 -60,-160 Q -30,-230 10,-160 Q 50,-210 80,-150 Q 110,-140 110,-90 Q 0,-70 -110,-90 Z" fill="#D7A85E" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
    <g transform={`rotate(${drink * 50} 100 -130)`}>
      <path d="M 96,-140 Q 150,-170 150,-230 L 176,-236 Q 196,-230 196,-212 L 160,-206 Q 168,-150 108,-104 Z" fill="#D7A85E" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
      <circle cx={170} cy={-224} r={5} fill={C.outline} />
    </g>
  </g>
);

/** Berceau de bois. */
export const Cradle: React.FC<{x: number; y: number; s?: number; wood?: string; rock?: number}> = ({x, y, s = 1, wood = '#A86A34', rock = 0}) => (
  <g transform={`translate(${x},${y}) scale(${s}) rotate(${rock})`}>
    <path d="M -90,-20 Q 0,40 90,-20" fill="none" stroke={C.outline} strokeWidth={14} strokeLinecap="round" />
    <path d="M -90,-20 Q 0,40 90,-20" fill="none" stroke="#6E4A2E" strokeWidth={7} strokeLinecap="round" />
    <path d="M -80,-100 L 80,-100 L 70,-30 Q 0,-10 -70,-30 Z" fill={wood} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
    {[-50, -20, 10, 40].map((lx) => (
      <path key={lx} d={`M ${lx},-96 L ${lx + 4},-34`} stroke="#6E4A2E" strokeWidth={5} />
    ))}
    <path d="M -80,-100 Q -100,-150 -60,-150 L -60,-100" fill={wood} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
  </g>
);

/** Petit signe (?, !, ✓, ✗) dans une pastille. */
export const Sign: React.FC<{x: number; y: number; s?: number; kind: '?' | '!' | 'ok' | 'no'}> = ({x, y, s = 1, kind}) => (
  <g transform={`translate(${x},${y}) scale(${s})`}>
    <circle r={44} fill={kind === 'ok' ? C.gold : kind === 'no' ? C.red : '#FFFFFF'} stroke={C.outline} strokeWidth={STROKE} />
    {kind === 'ok' ? (
      <path d="M -20,0 L -5,16 L 22,-16" fill="none" stroke={C.outline} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" />
    ) : kind === 'no' ? (
      <path d="M -16,-16 L 16,16 M 16,-16 L -16,16" stroke="#FFFFFF" strokeWidth={10} strokeLinecap="round" />
    ) : (
      <text y={20} textAnchor="middle" fontSize={60} fontWeight={900} fontFamily="Fredoka, sans-serif" fill={C.outline}>
        {kind}
      </text>
    )}
  </g>
);

/** Flèche simple. */
export const Arrow2: React.FC<{x1: number; y1: number; x2: number; y2: number; color?: string}> = ({x1, y1, x2, y2, color = C.gold}) => {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const h = 26;
  return (
    <g>
      <path d={`M ${x1},${y1} L ${x2},${y2}`} stroke={C.outline} strokeWidth={18} strokeLinecap="round" />
      <path d={`M ${x1},${y1} L ${x2},${y2}`} stroke={color} strokeWidth={9} strokeLinecap="round" />
      <path
        d={`M ${x2 + Math.cos(a) * h},${y2 + Math.sin(a) * h} L ${x2 + Math.cos(a + 2.3) * h},${y2 + Math.sin(a + 2.3) * h} L ${x2 + Math.cos(a - 2.3) * h},${y2 + Math.sin(a - 2.3) * h} Z`}
        fill={color}
        stroke={C.outline}
        strokeWidth={5}
        strokeLinejoin="round"
      />
    </g>
  );
};

/** Livre ouvert (dictionnaire). */
export const Book: React.FC<{x: number; y: number; s?: number}> = ({x, y, s = 1}) => (
  <g transform={`translate(${x},${y}) scale(${s})`}>
    <path d="M 0,-60 Q -60,-80 -120,-60 L -120,50 Q -60,30 0,50 Z" fill="#FBF3E0" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
    <path d="M 0,-60 Q 60,-80 120,-60 L 120,50 Q 60,30 0,50 Z" fill="#FBF3E0" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
    {[-30, -10, 10, 30].map((ly) => (
      <g key={ly}>
        <path d={`M -100,${ly - 10} Q -60,${ly - 22} -20,${ly - 10}`} fill="none" stroke="#B8A27A" strokeWidth={5} />
        <path d={`M 20,${ly - 10} Q 60,${ly - 22} 100,${ly - 10}`} fill="none" stroke="#B8A27A" strokeWidth={5} />
      </g>
    ))}
    <path d="M -126,50 Q -60,34 0,56 Q 60,34 126,50 L 126,62 Q 60,46 0,68 Q -60,46 -126,62 Z" fill="#8A3A2A" stroke={C.outline} strokeWidth={4} />
  </g>
);

/** Petite carte sépia avec un dessin et un nom (souffrances de Yaakov). */
export const Vignette: React.FC<{x: number; y: number; s?: number; label: string; children?: React.ReactNode}> = ({x, y, s = 1, label, children}) => (
  <g transform={`translate(${x},${y}) scale(${s})`}>
    <rect x={-70} y={-80} width={140} height={160} rx={14} fill="#E9D6B0" stroke={C.outline} strokeWidth={STROKE * 0.8} />
    <rect x={-60} y={-70} width={120} height={110} rx={8} fill="#D8BE8C" />
    <g style={{filter: 'sepia(0.85)'}}>{children}</g>
    <text y={68} textAnchor="middle" fontSize={24} fontWeight={800} fontFamily="Fredoka, sans-serif" fill="#5A3A1E">
      {label}
    </text>
  </g>
);

/** Cœur. */
export const Heart: React.FC<{x: number; y: number; s?: number; color?: string}> = ({x, y, s = 1, color = C.red}) => (
  <path transform={`translate(${x},${y}) scale(${s})`} d="M 0,40 C -60,0 -50,-50 -20,-50 C 0,-50 0,-30 0,-20 C 0,-30 0,-50 20,-50 C 50,-50 60,0 0,40 Z" fill={color} stroke={C.outline} strokeWidth={STROKE * 0.8} />
);

/** Notes de musique. */
export const Notes: React.FC<{x: number; y: number; s?: number; frame: number}> = ({x, y, s = 1, frame}) => (
  <g transform={`translate(${x},${y}) scale(${s})`}>
    {[0, 1, 2].map((k) => {
      const t = ((frame * 0.02 + k / 3) % 1);
      return (
        <g key={k} transform={`translate(${-40 + k * 40 + Math.sin(t * 6) * 10},${-t * 120})`} opacity={1 - t}>
          <ellipse cx={0} cy={0} rx={14} ry={10} fill={C.outline} />
          <path d="M 12,0 L 12,-46 L 26,-38" fill="none" stroke={C.outline} strokeWidth={5} />
        </g>
      );
    })}
  </g>
);
