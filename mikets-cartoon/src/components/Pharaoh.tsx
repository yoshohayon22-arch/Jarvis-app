import React from 'react';
import {C, STROKE} from '../theme';
import {Arm, Eye, Mood, Mouth} from './Face';

export type PharaohPose = {
  /** Penché en avant (degrés, + = vers la gauche, vers Yossef). */
  lean?: number;
  head?: number;
  /** Bras côté Yossef : [épaule, coude]. */
  arm?: [number, number];
  point?: boolean;
  mouth?: number;
  mood?: Mood;
  /** Sourcils : 0 = inquiets, 1 = levés (surprise). */
  brows?: number;
  eyeOpen?: number;
  lookX?: number;
  lookY?: number;
  /** 0..1 : debout (jambes tendues) ; l'origine reste la taille. */
  standing?: number;
  /** Cycle de marche (radians) quand il est debout ; `walk` 0..1 l'amplitude. */
  walkPhase?: number;
  walk?: number;
};

/** Hauteur supplémentaire des jambes debout (unités du personnage). */
export const PHARAOH_STAND = 130;

/** Trône d'or immense. Même origine que Pharaon : le centre de l'assise. */
export const Throne: React.FC<{x: number; y: number; scale?: number}> = ({x, y, scale = 1}) => (
  <g transform={`translate(${x},${y}) scale(${scale})`}>
    <defs>
      <linearGradient id="th-gold" x1="0" x2="1" y1="0" y2="1">
        <stop offset="0" stopColor={C.goldLight} />
        <stop offset="0.5" stopColor={C.gold} />
        <stop offset="1" stopColor={C.goldDark} />
      </linearGradient>
    </defs>
    {/* dossier */}
    <path d="M -190,60 L -190,-420 Q -190,-600 0,-600 Q 190,-600 190,-420 L 190,60 Z" fill="url(#th-gold)" stroke={C.outline} strokeWidth={STROKE * 1.2} />
    <path d="M -150,40 L -150,-415 Q -150,-560 0,-560 Q 150,-560 150,-415 L 150,40 Z" fill={C.lapis} stroke={C.outline} strokeWidth={STROKE} />
    {[-500, -440, -380, -320, -260, -200, -140, -80].map((yy, i) => (
      <path key={i} d={`M -150,${yy} Q 0,${yy - 46} 150,${yy}`} fill="none" stroke={i % 2 ? C.turquoise : C.gold} strokeWidth={12} opacity={0.9} />
    ))}
    {/* disque solaire ailé au sommet */}
    <g transform="translate(0,-610)">
      <path d="M -40,0 Q -150,-50 -250,10 Q -150,26 -40,22 Z" fill={C.turquoise} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
      <path d="M 40,0 Q 150,-50 250,10 Q 150,26 40,22 Z" fill={C.turquoise} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
      <path d="M -60,8 Q -150,-20 -225,10 M 60,8 Q 150,-20 225,10" fill="none" stroke={C.gold} strokeWidth={7} />
      <circle r={48} fill={C.red} stroke={C.outline} strokeWidth={STROKE * 1.2} />
      <circle r={30} fill={C.gold} />
    </g>
    {/* socle et assise */}
    <rect x={-215} y={52} width={430} height={150} rx={14} fill="url(#th-gold)" stroke={C.outline} strokeWidth={STROKE * 1.2} />
    {[-170, -110, -50, 10, 70, 130].map((xx, i) => (
      <rect key={i} x={xx} y={80} width={40} height={96} rx={8} fill={i % 2 ? C.turquoise : C.lapis} stroke={C.outline} strokeWidth={STROKE * 0.7} />
    ))}
    <rect x={-200} y={-6} width={400} height={64} rx={26} fill={C.red} stroke={C.outline} strokeWidth={STROKE * 1.2} />
    <path d="M -180,10 Q 0,-8 180,10" fill="none" stroke="#F08A6E" strokeWidth={8} strokeLinecap="round" opacity={0.7} />
  </g>
);

/** Accoudoirs (devant Pharaon) + repose-pieds. */
export const ThroneFront: React.FC<{x: number; y: number; scale?: number}> = ({x, y, scale = 1}) => (
  <g transform={`translate(${x},${y}) scale(${scale})`}>
    {[-1, 1].map((s) => (
      <g key={s} transform={`scale(${s},1)`}>
        <rect x={150} y={-96} width={78} height={150} rx={18} fill="url(#th-gold)" stroke={C.outline} strokeWidth={STROKE * 1.2} />
        <circle cx={189} cy={-100} r={42} fill={C.gold} stroke={C.outline} strokeWidth={STROKE * 1.2} />
        <circle cx={189} cy={-100} r={22} fill={C.turquoise} stroke={C.outline} strokeWidth={STROKE * 0.8} />
      </g>
    ))}
    <rect x={-170} y={176} width={230} height={30} rx={12} fill={C.lapis} stroke={C.outline} strokeWidth={STROKE} />
    <rect x={-150} y={182} width={190} height={8} rx={4} fill={C.gold} />
  </g>
);

/**
 * Pharaon : grand, némès rayé bleu et or, inquiet. Assis, tourné vers la gauche.
 * Découpé en parties : jambes, torse, bras, tête, némès, sourcils, yeux, bouche.
 */
export const Pharaoh: React.FC<{x: number; y: number; scale?: number; frame: number; pose: PharaohPose}> = ({
  x,
  y,
  scale = 1,
  frame,
  pose,
}) => {
  const {lean = 0, head = 0, arm = [14, 62], point = false, mouth = 0, mood = 'worried', brows = 0, eyeOpen = 1, lookX = -0.6, lookY = 0, standing = 0, walkPhase = 0, walk = 0} = pose;
  const d = PHARAOH_STAND * standing;
  const breathe = Math.sin(frame * 0.06) * 2;
  const browTilt = 16 * (1 - brows);
  const browLift = -9 * brows;

  return (
    <g transform={`translate(${x},${y}) scale(${scale})`}>
      <defs>
        <pattern id="ph-stripes" patternUnits="userSpaceOnUse" width={40} height={46}>
          <rect width={40} height={46} fill={C.lapis} />
          <rect y={30} width={40} height={16} fill={C.gold} />
        </pattern>
        <pattern id="ph-beard" patternUnits="userSpaceOnUse" width={30} height={16}>
          <rect width={30} height={16} fill={C.lapisDark} />
          <rect y={10} width={30} height={6} fill={C.gold} />
        </pattern>
      </defs>

      {/* jambes et pieds (assis sur le repose-pieds, ou debout) */}
      {[[-96, C.skinPharaoh], [-30, C.skinPharaohShade]].map(([lx0, col], i) => {
        const sw = Math.sin(walkPhase + i * Math.PI) * walk;
        const lx = (lx0 as number) + sw * 26;
        const up = Math.max(0, -Math.cos(walkPhase + i * Math.PI)) * walk * 22;
        return (
          <g key={i} transform={`translate(0,${-up})`}>
            <rect x={lx - 23} y={20} width={46} height={150 + d + up} rx={22} fill={col as string} stroke={C.outline} strokeWidth={STROKE} />
            <g transform={`translate(0,${d + up})`}>
              <path d={`M ${lx + 24},160 Q ${lx + 26},182 ${lx + 4},182 L ${lx - 44},182 Q ${lx - 60},180 ${lx - 52},168 Q ${lx - 40},156 ${lx - 18},156 Z`} fill={col as string} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
              <path d={`M ${lx - 24},150 L ${lx + 24},150`} stroke={C.gold} strokeWidth={9} strokeLinecap="round" />
            </g>
          </g>
        );
      })}
      {/* pagne blanc + tablier d'or */}
      <path d="M -92,-34 L 92,-34 L 104,36 Q 20,66 -134,52 Q -146,20 -120,6 Z" fill={C.cream} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
      <path d="M -60,-20 L -74,44 M -20,-22 L -26,54 M 30,-22 L 36,52" stroke="#DCCDA6" strokeWidth={5} strokeLinecap="round" />
      <path d="M -84,-26 L -24,-26 L -30,112 Q -58,128 -86,112 Z" fill={C.gold} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
      {[10, 46, 82].map((yy) => (
        <rect key={yy} x={-82} y={yy} width={52} height={14} fill={C.lapis} />
      ))}

      <g transform={`rotate(${-lean})`}>
        <g transform={`translate(0,${breathe})`}>
          {/* bras tenant la crosse (côté droit de l'écran) */}
          <Arm shoulder={[96, -186]} upper={-12} fore={-78} upperLen={96} foreLen={84} width={42} skin={C.skinPharaohShade} band={C.gold}>
            <g transform="rotate(86) translate(0,10)">
              <path d="M 0,120 L 0,-150 Q 0,-200 -36,-200 Q -66,-200 -66,-168" fill="none" stroke={C.outline} strokeWidth={24} strokeLinecap="round" />
              <path d="M 0,120 L 0,-150 Q 0,-200 -36,-200 Q -66,-200 -66,-168" fill="none" stroke={C.gold} strokeWidth={15} strokeLinecap="round" />
              <path d="M 0,120 L 0,-150 Q 0,-200 -36,-200 Q -66,-200 -66,-168" fill="none" stroke={C.lapis} strokeWidth={15} strokeDasharray="16 22" />
            </g>
          </Arm>

          {/* torse */}
          <path d="M -98,-190 Q -104,-212 -70,-214 L 70,-214 Q 104,-212 98,-190 L 84,-24 L -84,-24 Z" fill={C.skinPharaoh} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
          <path d="M 40,-210 L 96,-196 L 84,-26 L 30,-26 Z" fill={C.skinPharaohShade} opacity={0.6} />
          <rect x={-88} y={-44} width={176} height={26} rx={8} fill={C.gold} stroke={C.outline} strokeWidth={STROKE} />
          <circle cx={-54} cy={-31} r={9} fill={C.red} stroke={C.outline} strokeWidth={3} />
          {/* grand collier */}
          <clipPath id="ph-collar">
            <path d="M -120,-216 L 120,-216 L 120,-90 L -120,-90 Z" />
          </clipPath>
          <g clipPath="url(#ph-collar)">
            {[[108, 92, C.gold], [90, 74, C.turquoise], [72, 56, C.red], [54, 38, C.gold]].map(([rx, ry, c], i) => (
              <ellipse key={i} cx={0} cy={-212} rx={rx as number} ry={ry as number} fill={c as string} stroke={C.outline} strokeWidth={STROKE * 0.8} />
            ))}
          </g>

          {/* tête */}
          <g transform={`translate(0,-212) rotate(${head})`}>
            <rect x={-26} y={-30} width={52} height={40} rx={12} fill={C.skinPharaohShade} stroke={C.outline} strokeWidth={STROKE} />
            <g transform="translate(0,212)">
              {/* némès rayé bleu et or */}
              <path
                d="M -5,-420 C 62,-420 94,-384 98,-338 L 146,-232 Q 152,-208 126,-208 L 74,-208 L 74,-128 Q 74,-112 58,-112 L 40,-112 Q 26,-112 26,-128 L 26,-250 L -40,-250 L -40,-128 Q -40,-112 -54,-112 L -72,-112 Q -88,-112 -88,-128 L -88,-208 L -138,-208 Q -164,-208 -158,-232 L -108,-338 C -104,-384 -72,-420 -5,-420 Z"
                fill="url(#ph-stripes)"
                stroke={C.outline}
                strokeWidth={STROKE * 1.2}
                strokeLinejoin="round"
              />
              {/* barbe postiche */}
              <path d="M -24,-236 L -20,-166 Q -10,-150 0,-166 L 4,-236 Z" fill="url(#ph-beard)" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
              {/* visage */}
              <path d="M -84,-320 C -84,-372 -50,-388 -8,-388 C 36,-388 68,-372 68,-320 C 68,-262 38,-226 -10,-226 C -56,-226 -84,-262 -84,-320 Z" fill={C.skinPharaoh} stroke={C.outline} strokeWidth={STROKE} />
              <ellipse cx={-56} cy={-272} rx={16} ry={10} fill="#E2805C" opacity={0.4} />
              {/* bandeau d'or + uræus */}
              <path d="M -98,-352 Q -8,-384 86,-352 L 90,-374 Q -8,-408 -102,-374 Z" fill={C.gold} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
              <path d="M -22,-380 Q -30,-424 -8,-430 Q 16,-424 6,-380 Z" fill={C.gold} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
              <circle cx={-8} cy={-410} r={6} fill={C.red} />
              {/* sourcils (inquiets ↔ surpris) */}
              <g transform={`translate(-46,${-338 + browLift}) rotate(${-browTilt})`}>
                <rect x={-22} y={-5} width={44} height={11} rx={5} fill={C.hair} />
              </g>
              <g transform={`translate(22,${-338 + browLift}) rotate(${browTilt})`}>
                <rect x={-20} y={-5} width={40} height={11} rx={5} fill={C.hair} />
              </g>
              {/* yeux soulignés de khôl */}
              <path d="M -66,-312 L -92,-316 M 40,-312 L 62,-316" stroke={C.outline} strokeWidth={6} strokeLinecap="round" />
              <Eye cx={-46} cy={-312} rx={17} ry={19} open={eyeOpen} lookX={lookX} lookY={lookY} uid="ph-l" />
              <Eye cx={22} cy={-312} rx={16} ry={18} open={eyeOpen} lookX={lookX} lookY={lookY} uid="ph-r" />
              {/* nez */}
              <path d="M -16,-304 Q -34,-278 -14,-274" fill="none" stroke={C.skinPharaohShade} strokeWidth={6} strokeLinecap="round" />
              <g transform="translate(-14,-254)">
                <Mouth open={mouth} w={20} frame={frame} uid="ph" mood={mood} />
              </g>
            </g>
          </g>

          {/* bras côté Yossef : celui qui parle avec les mains */}
          <Arm shoulder={[-96, -186]} upper={arm[0]} fore={arm[1]} upperLen={96} foreLen={88} width={42} skin={C.skinPharaoh} band={C.gold} point={point} />
        </g>
      </g>
    </g>
  );
};
