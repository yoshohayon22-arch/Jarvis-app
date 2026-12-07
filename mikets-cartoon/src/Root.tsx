import React from 'react';
import {Composition, Folder} from 'remotion';
import {FPS, Format, SIZES} from './theme';
import {SCENE01_FRAMES, Scene01} from './scenes/Scene01';

// Une composition par scène et par format. Les scènes 0 et 2 à 9 s'ajouteront ici,
// puis une composition « Film » les enchaînera.
const SCENES = [{id: 'S01', title: 'Ce-n-est-pas-moi', component: Scene01, frames: SCENE01_FRAMES}];
const FORMATS: Array<{format: Format; suffix: string}> = [
  {format: 'landscape', suffix: '16x9'},
  {format: 'portrait', suffix: '9x16'},
];

export const RemotionRoot: React.FC = () => (
  <>
    {SCENES.map((sc) => (
      <Folder key={sc.id} name={`${sc.id}-${sc.title}`}>
        {FORMATS.map(({format, suffix}) => (
          <Composition
            key={suffix}
            id={`${sc.id}-${suffix}`}
            component={sc.component}
            durationInFrames={sc.frames}
            fps={FPS}
            width={SIZES[format].width}
            height={SIZES[format].height}
            defaultProps={{format, music: true}}
          />
        ))}
      </Folder>
    ))}
  </>
);
