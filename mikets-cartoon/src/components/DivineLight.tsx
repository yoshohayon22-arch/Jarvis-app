import React from 'react';
import {C} from '../theme';
import {rand} from '../lib/anim';

/**
 * La présence de Hachem n'est jamais représentée par une figure :
 * seulement cette lumière douce et dorée qui descend d'en haut.
 * `amount` 0..1 : la lumière descend (0 → 0.6) puis s'épanouit (0.6 → 1).
 */
export const DivineLight: React.FC<{
  x: number;
  floorY: number;
  topY?: number;
  amount: number;
  frame: number;
  layer: 'back' | 'front';
}> = ({x, floorY, topY = 0, amount, frame, layer}) => {
  if (amount <= 0) return null;
  const descend = Math.min(1, amount / 0.6);
  const bloom = Math.max(0, (amount - 0.45) / 0.55);
  const h = floorY - topY;
  const reach = topY + h * descend;
  const pulse = 1 + Math.sin(frame * 0.08) * 0.04;

  if (layer === 'back') {
    return (
      <g style={{mixBlendMode: 'screen'}}>
        <defs>
          <linearGradient id="dl-beam" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={C.lightCore} stopOpacity={0.75} />
            <stop offset="0.6" stopColor={C.light} stopOpacity={0.5} />
            <stop offset="1" stopColor={C.light} stopOpacity={0.12} />
          </linearGradient>
          <radialGradient id="dl-halo">
            <stop offset="0" stopColor={C.lightCore} stopOpacity={0.85} />
            <stop offset="0.5" stopColor={C.light} stopOpacity={0.35} />
            <stop offset="1" stopColor={C.light} stopOpacity={0} />
          </radialGradient>
          <clipPath id="dl-clip">
            <rect x={x - 800} y={topY} width={1600} height={reach - topY} />
          </clipPath>
          <filter id="dl-blur" x="-30%" y="-5%" width="160%" height="110%">
            <feGaussianBlur stdDeviation="22" />
          </filter>
        </defs>
        <g clipPath="url(#dl-clip)" filter="url(#dl-blur)" opacity={0.9 * pulse}>
          <path d={`M ${x - 70},${topY} L ${x + 110},${topY} L ${x + 330},${floorY + 30} L ${x - 300},${floorY + 30} Z`} fill="url(#dl-beam)" />
          <path d={`M ${x - 10},${topY} L ${x + 60},${topY} L ${x + 150},${floorY + 30} L ${x - 120},${floorY + 30} Z`} fill="url(#dl-beam)" />
        </g>
        <ellipse cx={x} cy={floorY - 230} rx={420 * bloom * pulse} ry={470 * bloom * pulse} fill="url(#dl-halo)" opacity={0.9 * bloom} />
        <ellipse cx={x} cy={floorY + 8} rx={330 * bloom} ry={52 * bloom} fill={C.light} opacity={0.5 * bloom} />
      </g>
    );
  }

  // Devant les personnages : poussières d'or qui descendent doucement.
  return (
    <g style={{mixBlendMode: 'screen'}} opacity={Math.min(1, amount * 1.6)}>
      {Array.from({length: 46}).map((_, i) => {
        const sx = x + (rand(i) - 0.5) * 560 * (0.35 + 0.65 * rand(i + 50));
        const speed = 0.9 + rand(i + 9) * 1.6;
        const span = h * 0.95;
        const py = topY + ((rand(i + 20) * span + frame * speed) % span);
        if (py > reach) return null;
        const tw = 0.5 + 0.5 * Math.sin(frame * 0.15 + i * 2.1);
        const r = 3 + rand(i + 70) * 6;
        const drift = Math.sin(frame * 0.03 + i) * 16;
        return i % 5 === 0 ? (
          <path
            key={i}
            transform={`translate(${sx + drift},${py}) scale(${(0.6 + tw * 0.7) * r * 0.22})`}
            d="M 0,-14 Q 2,-2 14,0 Q 2,2 0,14 Q -2,2 -14,0 Q -2,-2 0,-14 Z"
            fill={C.lightCore}
            opacity={0.9}
          />
        ) : (
          <circle key={i} cx={sx + drift} cy={py} r={r * (0.5 + tw * 0.5)} fill={C.light} opacity={0.35 + tw * 0.5} />
        );
      })}
    </g>
  );
};
