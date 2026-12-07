import React from 'react';
import {AbsoluteFill, Loop, Series, interpolate, staticFile, useCurrentFrame} from 'remotion';
import {Audio} from '@remotion/media';
import {Format} from './theme';
import {SCENES, SceneEntry} from './scenes';

const MUSIC_LOOP = 64 * 30;

/** Le film : les scènes à la suite, avec la musique par-dessus (plus basse sous les voix). */
export const makeFilm = (ids: string[], from: SceneEntry[] = SCENES) => {
  const list = from.filter((sc) => ids.includes(sc.id));
  const total = list.reduce((a, sc) => a + sc.frames, 0);
  const Film: React.FC<{format: Format}> = ({format}) => {
    const frame = useCurrentFrame();
    const vol = interpolate(frame, [0, 30, 110, 150, total - 120, total - 60, total - 1], [0, 0.5, 0.5, 0.17, 0.17, 0.4, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
    return (
      <AbsoluteFill style={{backgroundColor: '#000'}}>
        <Series>
          {list.map((sc) => (
            <Series.Sequence key={sc.id} durationInFrames={sc.frames} name={sc.id}>
              <sc.Component format={format} inFilm />
            </Series.Sequence>
          ))}
        </Series>
        <Loop durationInFrames={MUSIC_LOOP}>
          <Audio src={staticFile('music/theme_palais.mp3')} volume={vol} />
        </Loop>
      </AbsoluteFill>
    );
  };
  return {Film, total};
};
