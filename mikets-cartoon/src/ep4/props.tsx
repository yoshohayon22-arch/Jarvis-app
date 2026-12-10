import React from 'react';
import {C, STROKE} from '../theme';
import {wiggle} from '../lib/anim';

/** Âne bâté, vu de profil (tourné vers la droite). Origine : sol, sous le ventre. */
export const Donkey: React.FC<{x: number; y: number; scale?: number; frame: number; walk?: number; phase?: number; dir?: 1 | -1; load?: boolean; head?: number}> = ({
  x,
  y,
  scale = 1,
  frame,
  walk = 0,
  phase = 0,
  dir = 1,
  load = true,
  head = 0,
}) => {
  const sw = Math.sin(phase) * 18 * walk;
  const ear = wiggle(frame, 1.2, x) * 6;
  const coat = '#9A8A7A';
  const dark = '#7A6A5C';
  const leg = (lx: number, a: number, c: string) => (
    <g transform={`translate(${lx},-120) rotate(${a})`}>
      <rect x={-11} y={0} width={22} height={120} rx={10} fill={c} stroke={C.outline} strokeWidth={STROKE} />
      <rect x={-12} y={104} width={24} height={18} rx={5} fill="#3A2A22" stroke={C.outline} strokeWidth={STROKE * 0.7} />
    </g>
  );
  return (
    <g transform={`translate(${x},${y}) scale(${scale * dir},${scale})`}>
      <ellipse cx={0} cy={4} rx={150} ry={16} fill="#3A2218" opacity={0.2} />
      {leg(70, -sw, dark)}
      {leg(-80, sw, dark)}
      <path d="M -120,-210 Q -170,-200 -176,-150 Q -170,-140 -156,-150 Q -150,-190 -118,-190" fill={coat} stroke={C.outline} strokeWidth={STROKE} />
      <ellipse cx={0} cy={-170} rx={140} ry={70} fill={coat} stroke={C.outline} strokeWidth={STROKE} />
      <ellipse cx={0} cy={-136} rx={110} ry={30} fill="#C9BBAA" opacity={0.6} />
      {leg(90, sw, coat)}
      {leg(-60, -sw, coat)}
      {/* cou et tête */}
      <g transform={`translate(110,-200) rotate(${head})`}>
        <path d="M -20,30 L 40,-70 L 90,-40 L 40,40 Z" fill={coat} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
        <path d="M -10,0 L 40,-80" stroke="#3A2A22" strokeWidth={14} strokeLinecap="round" />
        <g transform="translate(70,-60)">
          <path d={`M -10,-20 L ${-30 + ear},-120 L 10,-30 Z`} fill={coat} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
          <path d={`M 10,-20 L ${16 - ear},-118 L 30,-26 Z`} fill={dark} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
          <ellipse cx={30} cy={10} rx={70} ry={40} transform="rotate(30)" fill={coat} stroke={C.outline} strokeWidth={STROKE} />
          <ellipse cx={80} cy={46} rx={30} ry={24} fill="#D8CEC2" stroke={C.outline} strokeWidth={STROKE} />
          <circle cx={84} cy={42} r={4} fill={C.outline} />
          <circle cx={20} cy={-4} r={9} fill={C.outline} />
          <circle cx={23} cy={-7} r={3} fill="#FFFFFF" />
        </g>
      </g>
      {load ? (
        <g>
          <rect x={-90} y={-262} width={180} height={34} rx={10} fill={C.red} stroke={C.outline} strokeWidth={STROKE} />
          {[-1, 1].map((k) => (
            <g key={k} transform={`translate(${k * 60},-200)`}>
              <path d="M -50,-50 Q -64,20 -40,60 Q 0,74 40,60 Q 64,20 50,-50 Z" fill="#D9B77A" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
              <path d="M -40,-40 L 40,-40" stroke="#8A552A" strokeWidth={8} strokeLinecap="round" />
            </g>
          ))}
        </g>
      ) : null}
    </g>
  );
};

/** Petite bourse de cuir nouée (le « paquet d'argent »). */
export const Purse: React.FC<{x?: number; y?: number; s?: number; open?: number; glow?: number}> = ({x = 0, y = 0, s = 1, open = 0, glow = 0}) => (
  <g transform={`translate(${x},${y}) scale(${s})`}>
    {glow > 0 ? <circle r={70} fill={C.goldLight} opacity={0.4 * glow} /> : null}
    <path d="M -34,6 Q -44,-30 -12,-34 L 12,-34 Q 44,-30 34,6 Q 40,40 0,42 Q -40,40 -34,6 Z" fill="#9A5A2A" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
    <path d="M -14,-34 Q 0,-50 14,-34" fill="#7A4220" stroke={C.outline} strokeWidth={STROKE} />
    <path d="M -18,-30 L 18,-30" stroke={C.gold} strokeWidth={6} strokeLinecap="round" />
    {open > 0
      ? [-14, 2, 16].map((cx, i) => (
          <circle key={i} cx={cx} cy={-40 - open * (14 + i * 6)} r={11} fill={C.gold} stroke={C.outline} strokeWidth={3} opacity={open} />
        ))
      : null}
  </g>
);

/** Lampe à huile qui vacille. */
export const OilLamp: React.FC<{x: number; y: number; frame: number; s?: number}> = ({x, y, frame, s = 1}) => {
  const f = 1 + wiggle(frame, 4, x) * 0.15;
  return (
    <g transform={`translate(${x},${y}) scale(${s})`}>
      <circle cy={-50} r={200 * f} fill="url(#ep4-lampglow)" />
      <path d="M -50,0 Q -50,-30 0,-30 Q 40,-30 60,-40 L 70,-30 Q 50,0 0,6 Q -50,6 -50,0 Z" fill="#B9793A" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
      <g transform={`translate(66,-42) scale(${f},${f * 1.1})`}>
        <path d="M 0,0 C -12,-14 -4,-30 2,-44 C 10,-30 16,-14 0,0 Z" fill={C.gold} />
        <path d="M 0,-2 C -5,-10 -1,-20 2,-28 C 6,-20 8,-10 0,-2 Z" fill={C.lightCore} />
      </g>
    </g>
  );
};

/** Halo de lampe (à placer une fois dans le décor). */
export const LampGlowDefs: React.FC = () => (
  <defs>
    <radialGradient id="ep4-lampglow">
      <stop offset="0" stopColor="#FFD27A" stopOpacity={0.55} />
      <stop offset="1" stopColor="#FFD27A" stopOpacity={0} />
    </radialGradient>
  </defs>
);

/** Jarre de terre (vide ou pleine). */
export const Jar: React.FC<{x: number; y: number; s?: number; tilt?: number; empty?: boolean}> = ({x, y, s = 1, tilt = 0, empty = false}) => (
  <g transform={`translate(${x},${y}) scale(${s}) rotate(${tilt})`}>
    <path d="M -30,-150 L 30,-150 L 26,-126 Q 74,-100 66,-40 Q 56,0 0,4 Q -56,0 -66,-40 Q -74,-100 -26,-126 Z" fill="#C9762A" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
    <ellipse cx={0} cy={-150} rx={30} ry={9} fill={empty ? '#3A2218' : C.goldLight} stroke={C.outline} strokeWidth={STROKE * 0.8} />
    <path d="M -58,-70 Q 0,-50 58,-70" fill="none" stroke="#8A4A1A" strokeWidth={8} />
  </g>
);

/** Petit pot du cadeau (baume, miel…) : couleur du contenu. */
export const GiftPot: React.FC<{x: number; y: number; s?: number; color: string; lid?: string}> = ({x, y, s = 1, color, lid = '#8A552A'}) => (
  <g transform={`translate(${x},${y}) scale(${s})`}>
    <path d="M -34,-60 L 34,-60 Q 50,-30 40,0 L -40,0 Q -50,-30 -34,-60 Z" fill={color} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
    <rect x={-38} y={-74} width={76} height={18} rx={8} fill={lid} stroke={C.outline} strokeWidth={STROKE} />
    <path d="M -20,-40 Q -10,-30 -18,-14" fill="none" stroke="#FFFFFF" strokeWidth={6} opacity={0.5} strokeLinecap="round" />
  </g>
);

/** Petit sachet noué (aromates, fruits secs). */
export const Pouch: React.FC<{x: number; y: number; s?: number; color: string}> = ({x, y, s = 1, color}) => (
  <g transform={`translate(${x},${y}) scale(${s})`}>
    <path d="M -36,0 Q -48,-46 -14,-60 L 14,-60 Q 48,-46 36,0 Z" fill={color} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
    <path d="M -14,-60 L -22,-80 M 14,-60 L 22,-80 M -14,-60 L 14,-60" stroke={C.outline} strokeWidth={5} strokeLinecap="round" />
  </g>
);

/** Amande / pistache (icônes du cadeau). */
export const Nut: React.FC<{x: number; y: number; s?: number; kind: 'almond' | 'pistachio' | 'peach'}> = ({x, y, s = 1, kind}) => (
  <g transform={`translate(${x},${y}) scale(${s})`}>
    {kind === 'almond' ? (
      <path d="M 0,-40 C 26,-20 26,24 0,40 C -26,24 -26,-20 0,-40 Z" fill="#C9884A" stroke={C.outline} strokeWidth={STROKE} />
    ) : kind === 'pistachio' ? (
      <g>
        <ellipse rx={26} ry={36} fill="#E8D7B0" stroke={C.outline} strokeWidth={STROKE} />
        <path d="M -6,-30 Q 10,0 -6,30" fill="#8DBE4A" stroke={C.outline} strokeWidth={3} />
      </g>
    ) : (
      <g>
        <circle r={40} fill="#F7A65A" stroke={C.outline} strokeWidth={STROKE} />
        <path d="M 0,-38 Q -12,0 0,38" fill="none" stroke="#E07A3A" strokeWidth={5} />
        <path d="M 4,-38 Q 20,-60 40,-54 Q 24,-36 4,-38 Z" fill="#6FBF5A" stroke={C.outline} strokeWidth={3} />
      </g>
    )}
  </g>
);

/** Coffre de bois (Yaakov y range le cadeau). `open` 0..1. */
export const Chest: React.FC<{x: number; y: number; s?: number; open?: number}> = ({x, y, s = 1, open = 0}) => (
  <g transform={`translate(${x},${y}) scale(${s})`}>
    <rect x={-110} y={-110} width={220} height={110} rx={10} fill="#8A552A" stroke={C.outline} strokeWidth={STROKE} />
    <rect x={-110} y={-70} width={220} height={14} fill={C.goldDark} stroke={C.outline} strokeWidth={3} />
    <g transform={`translate(-110,-110) rotate(${-open * 100}) translate(110,110)`}>
      <path d="M -116,-110 Q 0,-170 116,-110 Z" fill="#A86A34" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
    </g>
    <rect x={-14} y={-92} width={28} height={26} rx={5} fill={C.gold} stroke={C.outline} strokeWidth={3} />
  </g>
);

/** Corde ou lien (Chimon attaché). */
export const Rope: React.FC<{x: number; y: number; w: number}> = ({x, y, w}) => (
  <g transform={`translate(${x},${y})`}>
    <path d={`M ${-w / 2},0 Q 0,18 ${w / 2},0`} fill="none" stroke={C.outline} strokeWidth={16} strokeLinecap="round" />
    <path d={`M ${-w / 2},0 Q 0,18 ${w / 2},0`} fill="none" stroke="#C9A46A" strokeWidth={9} strokeLinecap="round" strokeDasharray="12 6" />
  </g>
);
