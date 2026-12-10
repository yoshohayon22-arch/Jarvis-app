import React from 'react';
import {interpolate, spring, staticFile, useVideoConfig} from 'remotion';
import {loadFont} from '@remotion/fonts';
import {C} from '../theme';

// Fredoka (licence OFL) : police ronde, embarquée dans public/fonts.
export const BUBBLE_FONT = 'Fredoka';
loadFont({family: BUBBLE_FONT, url: staticFile('fonts/fredoka-latin-600-normal.woff2'), weight: '600'});

/**
 * Petite bulle qui présente un personnage (« Yossef », « Pharaon », « Rachi »…).
 * Réutilisable partout : on lui donne un point d'ancrage à l'écran et l'image locale.
 * `tail` : où pointe la petite queue de la bulle par rapport à elle.
 */
export const NameBubble: React.FC<{
  text: string;
  x: number;
  y: number;
  /** Image locale depuis l'apparition de la bulle. */
  frame: number;
  duration?: number;
  tail?: 'down' | 'up' | 'right' | 'none';
  /** Taille relative (1 = normale). */
  size?: number;
}> = ({text, x, y, frame, duration = 75, tail = 'down', size = 1}) => {
  const {fps, width, height} = useVideoConfig();
  if (frame < 0 || frame >= duration) return null;
  const unit = (Math.min(width, height) / 1080) * size;
  const pop = spring({frame, fps, config: {damping: 10, stiffness: 160, mass: 0.6}});
  const out = interpolate(frame, [duration - 8, duration - 1], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const t = 16 * unit;
  const anchor =
    tail === 'down'
      ? 'translate(-50%, -100%)'
      : tail === 'up'
        ? 'translate(-50%, 0)'
        : tail === 'right'
          ? 'translate(-100%, -50%)'
          : 'translate(-50%, -50%)';
  const origin = tail === 'down' ? '50% 100%' : tail === 'up' ? '50% 0' : tail === 'right' ? '100% 50%' : '50% 50%';
  const tailStyle: React.CSSProperties =
    tail === 'down'
      ? {left: '50%', bottom: -t * 0.55, marginLeft: -t / 2}
      : tail === 'up'
        ? {left: '50%', top: -t * 0.55, marginLeft: -t / 2}
        : {right: -t * 0.55, top: '50%', marginTop: -t / 2};
  return (
    <div style={{position: 'absolute', left: x, top: y, transform: anchor}}>
      <div
        style={{
          position: 'relative',
          transform: `scale(${pop * out}) rotate(${(1 - pop) * -8}deg)`,
          transformOrigin: origin,
          margin: t,
          padding: `${9 * unit}px ${26 * unit}px ${11 * unit}px`,
          borderRadius: 999,
          background: C.cream,
          border: `${5 * unit}px solid ${C.outline}`,
          boxShadow: `0 ${6 * unit}px 0 rgba(58,34,24,0.25)`,
          fontFamily: `${BUBBLE_FONT}, sans-serif`,
          fontWeight: 600,
          fontSize: 44 * unit,
          lineHeight: 1.1,
          color: C.outline,
          whiteSpace: 'nowrap',
        }}
      >
        {tail !== 'none' ? (
          <div
            style={{
              position: 'absolute',
              width: t,
              height: t,
              background: C.cream,
              borderRight: `${5 * unit}px solid ${C.outline}`,
              borderBottom: `${5 * unit}px solid ${C.outline}`,
              transform: `rotate(${tail === 'down' ? 45 : tail === 'up' ? -135 : -45}deg)`,
              ...tailStyle,
            }}
          />
        ) : null}
        <span style={{position: 'relative'}}>{text}</span>
      </div>
    </div>
  );
};
