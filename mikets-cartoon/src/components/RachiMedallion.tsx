import React from 'react';
import {AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {C, STROKE} from '../theme';
import {blink, wiggle} from '../lib/anim';
import {audioOf, mouthAt} from '../lib/audio';
import {Cast, RACHI_IN, RACHI_OUT} from '../lib/timeline';
import {SageBust} from './Sages';
import {Eye, Mouth} from './Face';
import {NameBubble} from './NameBubble';

/** Rachi lui-même (buste) : utilisé dans le médaillon et, à la fin, hors du médaillon. */
export const RachiBust: React.FC<{frame: number; open: number; speaking: boolean; rise?: number; wink?: boolean; lookX?: number}> = ({
  frame,
  open,
  speaking,
  rise = 0,
  wink = false,
  lookX = 0,
}) => {
  const nod = speaking ? wiggle(frame, 1.6, 4) * 2.6 : 0;
  const bob = speaking ? open * -5 : 0;
  const browUp = speaking ? Math.max(0, wiggle(frame, 0.7, 9)) * 9 : 0;
  const eyeOpen = blink(frame, 5, 80);
  const quill = wiggle(frame, 2.2, 2) * 5 + (speaking ? open * 8 : 0);
  return (
          <g transform={`translate(0,${rise + bob})`}>
      {/* robe */}
      <path d="M -250,300 C -240,150 -170,84 -96,70 Q 0,48 96,70 C 170,84 240,150 250,300 Z" fill="#34507F" stroke={C.outline} strokeWidth={STROKE * 1.2} />
      <path d="M -96,70 Q 0,170 96,70 Q 0,110 -96,70 Z" fill="#27406B" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />

      <g transform={`rotate(${nod} 0 60)`}>
        {/* cheveux blancs sur les tempes */}
        {[-1, 1].map((s) => (
          <g key={s} transform={`scale(${s},1)`}>
            <circle cx={100} cy={-70} r={26} fill="#FAFAF5" stroke="#9A8C7C" strokeWidth={4} />
            <circle cx={108} cy={-36} r={22} fill="#FAFAF5" stroke="#9A8C7C" strokeWidth={4} />
          </g>
        ))}
        {/* visage */}
        <ellipse cx={0} cy={-66} rx={100} ry={106} fill={C.skinRachi} stroke={C.outline} strokeWidth={STROKE * 1.1} />
        {/* grande barbe blanche */}
        <path
          d="M -104,-46 C -128,10 -118,74 -86,112 C -70,150 -34,178 0,190 C 34,178 70,150 86,112 C 118,74 128,10 104,-46 C 92,-8 60,8 0,8 C -60,8 -92,-8 -104,-46 Z"
          fill="#FAFAF5"
          stroke="#9A8C7C"
          strokeWidth={STROKE}
          strokeLinejoin="round"
        />
        <path d="M -60,96 Q -40,128 -22,150 M 60,96 Q 40,128 22,150 M 0,110 L 0,168" fill="none" stroke="#D9D2C6" strokeWidth={5} strokeLinecap="round" />
        {/* joues */}
        <circle cx={-60} cy={-34} r={22} fill="#F29A86" opacity={0.55} />
        <circle cx={60} cy={-34} r={22} fill="#F29A86" opacity={0.55} />
        {/* bouche, sous la moustache */}
        <g transform="translate(0,34)">
          <Mouth open={open} w={24} frame={frame} uid="ra" mood="smile" />
        </g>
        {/* moustache */}
        <path d="M 0,-6 C -20,-18 -58,-10 -74,18 C -50,30 -20,26 0,12 C 20,26 50,30 74,18 C 58,-10 20,-18 0,-6 Z" fill="#FAFAF5" stroke="#9A8C7C" strokeWidth={STROKE * 0.9} strokeLinejoin="round" />
        {/* nez */}
        <ellipse cx={0} cy={-30} rx={21} ry={19} fill={C.skinRachiShade} stroke={C.outline} strokeWidth={STROKE * 0.8} />
        <ellipse cx={-6} cy={-36} rx={6} ry={4} fill="#FFFFFF" opacity={0.6} />
        {/* yeux malicieux */}
        <Eye cx={-42} cy={-80} rx={15} ry={15} open={eyeOpen} lookX={lookX} uid="ra-l" iris="#5B7FA8" />
        <Eye cx={42} cy={-80} rx={15} ry={15} open={wink ? 0 : eyeOpen} lookX={lookX} uid="ra-r" iris="#5B7FA8" />
        {/* pattes d'oie du sourire */}
        <path d="M -66,-72 l -12,-6 M -66,-64 l -13,3 M 66,-72 l 12,-6 M 66,-64 l 13,3" stroke={C.skinRachiShade} strokeWidth={4} strokeLinecap="round" />
        <path d="M -58,-62 Q -42,-54 -26,-62 M 26,-62 Q 42,-54 58,-62" fill="none" stroke={C.skinRachiShade} strokeWidth={5} strokeLinecap="round" />
        {/* sourcils blancs broussailleux */}
        <g transform={`translate(-44,${-116 - browUp}) rotate(-12)`}>
          <rect x={-26} y={-9} width={52} height={18} rx={9} fill="#FAFAF5" stroke="#9A8C7C" strokeWidth={3.5} />
        </g>
        <g transform={`translate(44,${-116 - browUp}) rotate(12)`}>
          <rect x={-26} y={-9} width={52} height={18} rx={9} fill="#FAFAF5" stroke="#9A8C7C" strokeWidth={3.5} />
        </g>
        {/* bonnet médiéval */}
        <path d="M -112,-128 C -132,-250 -40,-268 20,-262 C 110,-254 132,-190 110,-128 Q 0,-162 -112,-128 Z" fill="#8E2F3A" stroke={C.outline} strokeWidth={STROKE * 1.2} strokeLinejoin="round" />
        <path d="M -116,-124 Q 0,-162 114,-124 L 112,-102 Q 0,-140 -114,-102 Z" fill="#6F222C" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
        <path d="M -70,-216 Q -20,-246 40,-236" fill="none" stroke="#B2505A" strokeWidth={8} strokeLinecap="round" />
      </g>

      {/* livre ouvert */}
      <g transform="translate(-56,232)">
        <path d="M -130,-24 Q -66,-48 0,-24 Q 66,-48 130,-24 L 130,60 L -130,60 Z" fill="#FFF8E6" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
        <path d="M 0,-24 L 0,60" stroke={C.outline} strokeWidth={4} />
      </g>
      {/* main et plume */}
      <g transform={`translate(142,186) rotate(${quill})`}>
        <g transform="rotate(24)">
          <path d="M 0,10 L -6,-150 C -40,-170 -40,-250 6,-290 C 44,-250 40,-170 8,-150 Z" fill="#FFFFFF" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
          <path d="M 2,0 L 4,-270" stroke="#B9B2A6" strokeWidth={4} />
          <path d="M -16,-190 L 2,-176 M -18,-220 L 3,-206 M 24,-196 L 4,-182 M 24,-228 L 4,-214" stroke="#D9D2C6" strokeWidth={3.5} strokeLinecap="round" />
        </g>
        <path d="M -36,60 Q -44,-6 4,-10 Q 40,-8 40,30 L 46,90 L -30,96 Z" fill="#34507F" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
        <circle cx={2} cy={-4} r={30} fill={C.skinRachi} stroke={C.outline} strokeWidth={STROKE} />
        <path d="M -14,-2 q 14,14 30,2" fill="none" stroke={C.outline} strokeWidth={3.5} strokeLinecap="round" />
      </g>
    </g>
  );
};

/**
 * LE composant Rachi, réutilisé à chaque commentaire (14 fois dans le film).
 * À placer dans une <Sequence> dont la durée vient de la timeline :
 * l'image se teinte, le médaillon s'ouvre, Rachi explique, le médaillon se referme.
 *
 *   <Sequence from={it.from} durationInFrames={it.duration}>
 *     <RachiMedallion audio="s01_02_rachi" />
 *   </Sequence>
 */
export const RachiMedallion: React.FC<{
  audio: string;
  /** Petit clin d'œil complice pendant la réplique. */
  wink?: boolean;
  /** Côté du médaillon en paysage. */
  side?: 'left' | 'right';
  /** Bulle de présentation (ex. « Rachi ») : à donner la première fois qu'il apparaît. */
  label?: string;
  /** Illustration à côté du médaillon (ligne du temps, jeu de mots…). */
  extra?: (p: {frame: number; width: number; height: number; portrait: boolean}) => React.ReactNode;
  /** Rachi (défaut) ou l'un des deux sages du Midrach, qui partagent alors le médaillon. */
  cast?: Cast;
}> = ({audio, wink = false, side = 'left', label, extra, cast = 'rachi'}) => {
  const frame = useCurrentFrame();
  const {fps, width, height, durationInFrames} = useVideoConfig();
  const portrait = height > width;
  const voice = audioOf(audio);
  const local = frame - RACHI_IN;
  const speaking = local >= 0 && local < voice.durationInFrames;
  const open = mouthAt(audio, local);

  const pop = spring({frame, fps, config: {damping: 11, stiffness: 120, mass: 0.7}});
  const out = interpolate(frame, [durationInFrames - RACHI_OUT, durationInFrames - 2], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.in(Easing.cubic),
  });
  const scale = pop * out;
  const iris = interpolate(frame, [5, RACHI_IN], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  const tint = Math.min(1, frame / 12, (durationInFrames - frame) / 12);

  const size = portrait ? width * 0.74 : height * 0.66;
  const cx = portrait ? width * 0.5 : side === 'left' ? width * 0.25 : width * 0.74;
  const cy = portrait ? (side === 'left' ? height * 0.68 : height * 0.26) : height * 0.56;

  const winkNow = wink && local > 20 && local < 34;
  const rise = (1 - iris) * 90;

  return (
    <AbsoluteFill>
      {/* l'image figée se teinte légèrement */}
      <AbsoluteFill style={{backgroundColor: '#2B1F5C', opacity: 0.42 * tint}} />
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${cx}px ${cy}px, rgba(255,226,122,0.28) 0, rgba(255,226,122,0) ${size * 0.95}px)`,
          opacity: tint,
        }}
      />
      <svg
        viewBox="-300 -300 600 600"
        width={size}
        height={size}
        style={{
          position: 'absolute',
          left: cx - size / 2,
          top: cy - size / 2,
          overflow: 'visible',
          transform: `scale(${scale}) rotate(${(1 - pop) * -25}deg)`,
          filter: 'drop-shadow(0 18px 26px rgba(20,10,40,0.45))',
        }}
      >
        <defs>
          <radialGradient id="ra-bg" cx="0.5" cy="0.38" r="0.75">
            <stop offset="0" stopColor="#FFF6DA" />
            <stop offset="0.7" stopColor="#F3D9A0" />
            <stop offset="1" stopColor="#D9B06A" />
          </radialGradient>
          <linearGradient id="ra-gold" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor={C.goldLight} />
            <stop offset="0.5" stopColor={C.gold} />
            <stop offset="1" stopColor={C.goldDark} />
          </linearGradient>
          <clipPath id="ra-clip">
            <circle r={246 * iris} />
          </clipPath>
        </defs>

        {/* anneau d'or */}
        <circle r={272} fill="url(#ra-gold)" stroke={C.outline} strokeWidth={STROKE * 1.4} />
        <circle r={248} fill={C.lapisDark} stroke={C.outline} strokeWidth={STROKE} />
        <g transform={`rotate(${(1 - pop) * 120 + frame * 0.12})`}>
          {Array.from({length: 16}).map((_, i) => (
            <circle key={i} cx={260 * Math.cos((i * Math.PI) / 8)} cy={260 * Math.sin((i * Math.PI) / 8)} r={7} fill={i % 2 ? C.turquoise : C.red} stroke={C.outline} strokeWidth={2.5} />
          ))}
        </g>

        <g clipPath="url(#ra-clip)">
          <circle r={248} fill="url(#ra-bg)" />
          {Array.from({length: 12}).map((_, i) => (
            <path key={i} d="M 0,0 L -26,-300 L 26,-300 Z" transform={`rotate(${i * 30 + frame * 0.1})`} fill="#FFFFFF" opacity={0.16} />
          ))}

          {cast === 'rachi' ? (
            <RachiBust frame={frame} open={open} speaking={speaking} rise={rise} wink={winkNow} lookX={portrait ? 0 : side === 'left' ? 0.4 : -0.4} />
          ) : (
            ([0, 1] as const).map((who) => {
              const me = cast === (who === 0 ? 'sage0' : 'sage1');
              return (
                <g key={who} transform={`translate(${who === 0 ? -108 : 108},${70 + rise + (me ? -10 : 14)}) scale(${me ? 0.6 : 0.52})`}>
                  <SageBust who={who} frame={frame} open={me ? open : 0} speaking={me && speaking} listening={!me} />
                </g>
              );
            })
          )}
        </g>
        <circle r={248} fill="none" stroke={C.outline} strokeWidth={STROKE} />
        {/* petit éclat à l'ouverture */}
        {frame < 26
          ? Array.from({length: 8}).map((_, i) => {
              const d = 280 + frame * 7;
              const a = (i * Math.PI) / 4 + 0.3;
              return <circle key={i} cx={d * Math.cos(a)} cy={d * Math.sin(a)} r={Math.max(0, 12 - frame * 0.45)} fill={C.goldLight} />;
            })
          : null}
      </svg>
      {extra ? (
        <AbsoluteFill style={portrait ? {top: side === 'left' ? 0 : height * 0.5, height: height * 0.5} : {left: side === 'left' ? width * 0.5 : 0, width: width * 0.5}}>
          {extra({frame: frame - RACHI_IN, width: portrait ? width : width * 0.5, height: portrait ? height * 0.5 : height, portrait})}
        </AbsoluteFill>
      ) : null}
      {label ? <NameBubble text={label} x={cx} y={cy + size * 0.44} frame={frame - RACHI_IN + 4} duration={80} tail="up" /> : null}
    </AbsoluteFill>
  );
};
