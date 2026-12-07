import React from 'react';
import {Composition, Folder} from 'remotion';
import {FPS, Format, SIZES} from './theme';
import {makeFilm} from './Film';
import {SCENES} from './scenes';
import {E2_SCENES} from './ep2';

// Une composition par scène et par format, puis le film qui les enchaîne.
const FORMATS: Array<{format: Format; suffix: string}> = [
  {format: 'landscape', suffix: '16x9'},
  {format: 'portrait', suffix: '9x16'},
];
const FILMS = [
  {id: 'Film', ...makeFilm(SCENES.map((sc) => sc.id))},
  // Partie dont toutes les voix sont enregistrées (scènes 0 à 4).
  {id: 'Partie1', ...makeFilm(['S00', 'S01', 'S02', 'S03', 'S04'])},
  // Épisode 2 (Bérechit 41, 39-52).
  {id: 'Ep2', ...makeFilm(E2_SCENES.map((sc) => sc.id), E2_SCENES)},
];

export const RemotionRoot: React.FC = () => (
  <>
    {FILMS.map((f) => (
      <Folder key={f.id} name={f.id}>
        {FORMATS.map(({format, suffix}) => (
          <Composition key={suffix} id={`${f.id}-${suffix}`} component={f.Film} durationInFrames={f.total} fps={FPS} width={SIZES[format].width} height={SIZES[format].height} defaultProps={{format}} />
        ))}
      </Folder>
    ))}
    {[...SCENES, ...E2_SCENES].map((sc) => (
      <Folder key={sc.id} name={`${sc.id}-${sc.title}`}>
        {FORMATS.map(({format, suffix}) => (
          <Composition key={suffix} id={`${sc.id}-${suffix}`} component={sc.Component} durationInFrames={sc.frames} fps={FPS} width={SIZES[format].width} height={SIZES[format].height} defaultProps={{format}} />
        ))}
      </Folder>
    ))}
  </>
);
