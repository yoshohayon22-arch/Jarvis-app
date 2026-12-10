import React from 'react';
import {Composition, Folder} from 'remotion';
import {FPS, Format, SIZES} from './theme';
import {makeFilm} from './Film';
import {SCENES} from './scenes';
import {E2_SCENES} from './ep2';
import {E4_SCENES} from './ep4';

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
  // Épisode 4 (Bérechit 42, 19 – 43, 15).
  {id: 'Ep4', ...makeFilm(E4_SCENES.map((sc) => sc.id), E4_SCENES, ['E4S05', 'E4S06', 'E4S07', 'E4S08', 'E4S09', 'E4S10'])},
  // Version WhatsApp en deux parties (coupure après la scène 6)
  {id: 'Ep4a', ...makeFilm(['E4S00', 'E4S01', 'E4S02', 'E4S03', 'E4S04', 'E4S05', 'E4S06'], E4_SCENES, ['E4S05', 'E4S06', 'E4S07', 'E4S08', 'E4S09', 'E4S10'])},
  {id: 'Ep4b', ...makeFilm(['E4S07', 'E4S08', 'E4S09', 'E4S10', 'E4S11'], E4_SCENES, ['E4S05', 'E4S06', 'E4S07', 'E4S08', 'E4S09', 'E4S10'])},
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
    {[...SCENES, ...E2_SCENES, ...E4_SCENES].map((sc) => (
      <Folder key={sc.id} name={`${sc.id}-${sc.title}`}>
        {FORMATS.map(({format, suffix}) => (
          <Composition key={suffix} id={`${sc.id}-${suffix}`} component={sc.Component} durationInFrames={sc.frames} fps={FPS} width={SIZES[format].width} height={SIZES[format].height} defaultProps={{format}} />
        ))}
      </Folder>
    ))}
  </>
);
