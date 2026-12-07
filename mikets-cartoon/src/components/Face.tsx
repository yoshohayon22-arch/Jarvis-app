import React from 'react';
import {C, STROKE} from '../theme';
import {clamp} from '../lib/anim';

export type Mood = 'neutral' | 'smile' | 'worried';

/**
 * Bouche animée : `open` (0..1) vient de l'énergie de la voix (lib/audio).
 * Fermée, elle prend la forme de l'humeur ; ouverte, sa largeur varie d'une
 * image à l'autre pour donner des formes de voyelles différentes.
 */
export const Mouth: React.FC<{
  open: number;
  w: number;
  frame: number;
  uid: string;
  mood?: Mood;
  stroke?: number;
}> = ({open, w, frame, uid, mood = 'neutral', stroke = STROKE * 0.8}) => {
  const o = clamp(open);
  if (o < 0.07) {
    const curve = mood === 'smile' ? w * 0.5 : mood === 'worried' ? -w * 0.28 : w * 0.14;
    return (
      <path
        d={`M ${-w},0 Q 0,${curve} ${w},0`}
        fill="none"
        stroke={C.outline}
        strokeWidth={stroke}
        strokeLinecap="round"
      />
    );
  }
  const v = 0.5 + 0.5 * Math.sin(Math.floor(frame / 3) * 2.4);
  const ww = w * (0.72 + 0.28 * v);
  const h = w * (0.3 + 1.0 * o) * (1.15 - 0.3 * v);
  const d = `M ${-ww},0 Q 0,${-h * 0.22} ${ww},0 C ${ww},${h * 1.15} ${-ww},${h * 1.15} ${-ww},0 Z`;
  return (
    <g>
      <clipPath id={`${uid}-mouth`}>
        <path d={d} />
      </clipPath>
      <path d={d} fill={C.mouth} />
      <g clipPath={`url(#${uid}-mouth)`}>
        <ellipse cx={0} cy={h * 0.95} rx={ww * 0.7} ry={h * 0.42} fill={C.tongue} />
        {o > 0.3 ? <rect x={-ww} y={-h * 0.3} width={ww * 2} height={h * 0.42} fill={C.white} /> : null}
      </g>
      <path d={d} fill="none" stroke={C.outline} strokeWidth={stroke} strokeLinejoin="round" />
    </g>
  );
};

/** Œil rond de cartoon : paupière (open 0..1), regard (lookX/lookY -1..1). */
export const Eye: React.FC<{
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  open?: number;
  lookX?: number;
  lookY?: number;
  uid: string;
  iris?: string;
  happy?: boolean;
  stroke?: number;
}> = ({cx, cy, rx, ry, open = 1, lookX = 0, lookY = 0, uid, iris = '#4A2A16', happy = false, stroke = STROKE * 0.7}) => {
  if (happy || open < 0.25) {
    const k = happy ? -1 : 1;
    return (
      <path
        d={`M ${cx - rx},${cy} Q ${cx},${cy + k * ry * 0.75} ${cx + rx},${cy}`}
        fill="none"
        stroke={C.outline}
        strokeWidth={stroke * 1.15}
        strokeLinecap="round"
      />
    );
  }
  const eh = ry * (0.35 + 0.65 * open);
  const pr = Math.min(rx, ry) * 0.62;
  return (
    <g>
      <clipPath id={`${uid}-eye`}>
        <ellipse cx={cx} cy={cy} rx={rx} ry={eh} />
      </clipPath>
      <ellipse cx={cx} cy={cy} rx={rx} ry={eh} fill={C.white} />
      <g clipPath={`url(#${uid}-eye)`}>
        <circle cx={cx + lookX * rx * 0.4} cy={cy + lookY * ry * 0.35} r={pr} fill={iris} />
        <circle cx={cx + lookX * rx * 0.4} cy={cy + lookY * ry * 0.35} r={pr * 0.55} fill="#1B0F0A" />
        <circle cx={cx + lookX * rx * 0.4 - pr * 0.3} cy={cy + lookY * ry * 0.35 - pr * 0.35} r={pr * 0.28} fill={C.white} />
      </g>
      <ellipse cx={cx} cy={cy} rx={rx} ry={eh} fill="none" stroke={C.outline} strokeWidth={stroke} />
    </g>
  );
};

/**
 * Bras articulé (épaule + coude). Angles en degrés, 0 = vers le bas,
 * positif = vers la gauche de l'écran. `fore` est relatif au bras.
 */
export const Arm: React.FC<{
  shoulder: [number, number];
  upper: number;
  fore: number;
  upperLen: number;
  foreLen: number;
  width: number;
  skin: string;
  sleeve?: string;
  band?: string;
  point?: boolean;
  children?: React.ReactNode;
}> = ({shoulder, upper, fore, upperLen, foreLen, width, skin, sleeve, band, point = false, children}) => {
  const r = width / 2;
  const limb = (len: number, fill: string) => (
    <rect x={-r} y={-r} width={width} height={len + width} rx={r} fill={fill} stroke={C.outline} strokeWidth={STROKE} />
  );
  return (
    <g transform={`translate(${shoulder[0]},${shoulder[1]}) rotate(${upper})`}>
      <g transform={`translate(0,${upperLen}) rotate(${fore})`}>
        {limb(foreLen, skin)}
        {band ? <rect x={-r} y={foreLen * 0.62} width={width} height={foreLen * 0.2} fill={band} stroke={C.outline} strokeWidth={STROKE * 0.7} /> : null}
        <g transform={`translate(0,${foreLen + r * 0.3})`}>
          {point ? (
            <rect x={-r * 0.32} y={r * 0.2} width={r * 0.64} height={r * 2.1} rx={r * 0.32} fill={skin} stroke={C.outline} strokeWidth={STROKE * 0.8} />
          ) : null}
          <circle r={r * 1.12} fill={skin} stroke={C.outline} strokeWidth={STROKE} />
          {!point ? <path d={`M ${-r * 0.5},${r * 0.55} q ${r * 0.5},${r * 0.45} ${r},0`} fill="none" stroke={C.outline} strokeWidth={STROKE * 0.55} strokeLinecap="round" /> : null}
          {children}
        </g>
      </g>
      {limb(upperLen, skin)}
      {/* cache la jointure du coude */}
      <circle cx={0} cy={upperLen} r={r - STROKE / 2} fill={skin} />
      {band && !sleeve ? <rect x={-r} y={upperLen * 0.3} width={width} height={upperLen * 0.22} fill={band} stroke={C.outline} strokeWidth={STROKE * 0.7} /> : null}
      {sleeve ? (
        <path
          d={`M ${-r - 4},${-r} Q 0,${-r - 8} ${r + 4},${-r} L ${r + 7},${upperLen * 0.55} Q 0,${upperLen * 0.68} ${-r - 7},${upperLen * 0.55} Z`}
          fill={sleeve}
          stroke={C.outline}
          strokeWidth={STROKE}
          strokeLinejoin="round"
        />
      ) : null}
    </g>
  );
};
