import {SceneEntry} from '../scenes';
import {E2S00} from './E2S00';
import {E2S01} from './E2S01';
import {E2S02} from './E2S02';
import {E2S03} from './E2S03';
import {E2S04} from './E2S04';
import {E2S05} from './E2S05';
import {E2S06} from './E2S06';
import {E2S07} from './E2S07';
import {E2S08} from './E2S08';

const t = (sc: {id: string; Component: SceneEntry['Component']; frames: number}, title: string): SceneEntry => ({...sc, title});

// Épisode 2 : une composition par scène (E2S00-16x9, E2S00-9x16…) et le film « Ep2 ».
export const E2_SCENES: SceneEntry[] = [
  t(E2S00, 'Le-rappel'),
  t(E2S01, 'Personne-n-est-sage-comme-toi'),
  t(E2S02, 'L-anneau-le-lin-et-le-collier'),
  t(E2S03, 'Le-deuxieme-char'),
  t(E2S04, 'Sans-toi-personne-ne-bouge'),
  t(E2S05, 'Tsafenat-Paneah-et-Asnath'),
  t(E2S06, 'Les-greniers-debordent'),
  t(E2S07, 'Menache-et-Ephraim'),
  t(E2S08, 'La-lecon'),
];
