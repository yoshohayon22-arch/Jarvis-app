import React from 'react';
import {C, STROKE} from '../theme';
import {Arm, Eye, Mood, Mouth} from './Face';

/**
 * Personnage secondaire (magicien, échanson, serviteur, villageois).
 * Origine : entre les pieds. `dir` = 1 regarde à droite, -1 à gauche.
 */
export const Courtier: React.FC<{
  x: number;
  y: number;
  uid: string;
  frame: number;
  scale?: number;
  dir?: 1 | -1;
  robe?: string;
  trim?: string;
  skin?: string;
  hat?: 'none' | 'cone' | 'cloth' | 'band';
  beard?: boolean;
  /** 0..1 : hausse les épaules, paumes vers le ciel. */
  shrug?: number;
  /** Bras libre : [épaule, coude] (remplace le haussement d'épaules). */
  arm?: [number, number];
  cup?: boolean;
  /** Objet dans la main proche (trompette, épée, faucille…). */
  held?: React.ReactNode;
  /** Accroupi / agenouillé 0..1. */
  kneel?: number;
  nod?: number;
  mouth?: number;
  mood?: Mood;
  eyeOpen?: number;
  lookX?: number;
  lookY?: number;
  seed?: number;
}> = ({
  x,
  y,
  uid,
  frame,
  scale = 1,
  dir = 1,
  robe = '#7A4FA0',
  trim = C.gold,
  skin = '#D69A68',
  hat = 'none',
  beard = false,
  shrug = 0,
  arm,
  cup = false,
  held,
  kneel = 0,
  nod = 0,
  mouth = 0,
  mood = 'neutral',
  eyeOpen = 1,
  lookX = 0.5,
  lookY = 0,
  seed = 0,
}) => {
  const breathe = Math.sin(frame * 0.07 + seed) * 1.5;
  const lift = -shrug * 10 + kneel * 70;
  const shade = '#B87C4E';
  const near: [number, number] = arm ?? [10 + shrug * 55, 4 + shrug * 72];
  const far: [number, number] = [-10 - shrug * 55, -4 - shrug * 72];
  return (
    <g transform={`translate(${x},${y}) scale(${scale * dir},${scale})`}>
      <ellipse cx={0} cy={4} rx={80} ry={13} fill="#3A2218" opacity={0.2} />
      <rect x={-34} y={-22} width={26} height={24} rx={10} fill="#8A5A2B" stroke={C.outline} strokeWidth={STROKE} />
      <rect x={8} y={-22} width={30} height={24} rx={10} fill="#8A5A2B" stroke={C.outline} strokeWidth={STROKE} />
      <g transform={`translate(0,${breathe + lift})`}>
        <Arm shoulder={[44, -246]} upper={far[0]} fore={far[1]} upperLen={62} foreLen={58} width={25} skin={shade} sleeve={robe} />
        <path d="M -52,-262 Q -56,-280 -34,-280 L 36,-280 Q 58,-280 54,-262 L 70,-16 Q 0,2 -70,-16 Z" fill={robe} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
        <path d="M -62,-44 Q 0,-28 62,-44 L 66,-22 Q 0,-6 -66,-22 Z" fill={trim} stroke={C.outline} strokeWidth={STROKE * 0.7} strokeLinejoin="round" />
        <path d="M -26,-280 Q 4,-236 34,-280" fill={trim} stroke={C.outline} strokeWidth={STROKE} />
        <g transform={`translate(4,-278) rotate(${nod})`}>
          <rect x={-14} y={-16} width={30} height={26} rx={9} fill={shade} stroke={C.outline} strokeWidth={STROKE} />
          <g transform="translate(4,-58)">
            <ellipse cx={0} cy={0} rx={56} ry={58} fill={skin} stroke={C.outline} strokeWidth={STROKE} />
            {beard ? <path d="M -44,22 Q -30,86 14,92 Q 52,84 54,20 Q 30,44 6,44 Q -24,44 -44,22 Z" fill="#4A3426" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" /> : null}
            {hat === 'cone' ? (
              <g>
                <path d="M -56,-22 Q -20,-150 16,-164 Q 40,-120 58,-22 Q 0,-48 -56,-22 Z" fill={robe} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
                <path d="M -58,-18 Q 0,-48 60,-18 L 60,-34 Q 0,-64 -58,-34 Z" fill={trim} stroke={C.outline} strokeWidth={STROKE * 0.8} strokeLinejoin="round" />
                <circle cx={14} cy={-166} r={12} fill={trim} stroke={C.outline} strokeWidth={STROKE * 0.8} />
              </g>
            ) : hat === 'cloth' ? (
              <path d="M -60,-10 C -70,-70 -20,-78 6,-76 C 50,-74 66,-40 60,-12 Q 40,-34 0,-34 Q -40,-34 -52,60 L -74,56 Q -74,10 -60,-10 Z" fill={C.cream} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
            ) : (
              <g>
                <path d="M -58,-8 C -66,-56 -30,-70 0,-70 C 34,-70 60,-52 58,-14 Q 30,-40 0,-38 Q -34,-36 -58,-8 Z" fill={C.hair} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
                {hat === 'band' ? <path d="M -58,-22 Q 0,-52 58,-26" fill="none" stroke={trim} strokeWidth={11} strokeLinecap="round" /> : null}
              </g>
            )}
            <path d={`M -2,${mood === 'worried' ? -24 : -20} Q 12,-28 26,${mood === 'worried' ? -18 : -22} M 36,-22 Q 44,-27 52,-20`} fill="none" stroke={C.hair} strokeWidth={6} strokeLinecap="round" />
            <Eye cx={12} cy={-2} rx={12} ry={14} open={eyeOpen} lookX={lookX} lookY={lookY} uid={`${uid}-l`} />
            <Eye cx={42} cy={-2} rx={9} ry={13} open={eyeOpen} lookX={lookX} lookY={lookY} uid={`${uid}-r`} />
            <path d="M 30,8 Q 42,16 30,22" fill="none" stroke={shade} strokeWidth={5} strokeLinecap="round" />
            <g transform="translate(26,36)">
              <Mouth open={mouth} w={14} frame={frame} uid={uid} mood={mood} />
            </g>
          </g>
        </g>
        <Arm shoulder={[-34, -246]} upper={near[0]} fore={near[1]} upperLen={62} foreLen={58} width={26} skin={skin} sleeve={robe}>
          {cup ? (
            <g transform="rotate(170) translate(-4,-10)">
              <path d="M -22,-40 L 22,-40 L 12,0 L -12,0 Z" fill={C.gold} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
              <rect x={-5} y={0} width={10} height={18} fill={C.goldDark} stroke={C.outline} strokeWidth={STROKE * 0.7} />
              <rect x={-18} y={16} width={36} height={9} rx={4} fill={C.gold} stroke={C.outline} strokeWidth={STROKE * 0.7} />
            </g>
          ) : null}
          {held}
        </Arm>
      </g>
    </g>
  );
};
