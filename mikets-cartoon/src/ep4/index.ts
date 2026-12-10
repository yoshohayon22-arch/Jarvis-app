import {SceneEntry} from '../scenes';
import {E4S00} from './E4S00';
import {E4S01} from './E4S01';
import {E4S02} from './E4S02';
import {E4S03} from './E4S03';
import {E4S04} from './E4S04';
import {E4S05} from './E4S05';
import {E4S06} from './E4S06';
import {E4S07} from './E4S07';
import {E4S08} from './E4S08';
import {E4S09} from './E4S09';
import {E4S10} from './E4S10';
import {E4S11} from './E4S11';

const t = (sc: {id: string; Component: SceneEntry['Component']; frames: number}, title: string): SceneEntry => ({...sc, title});

// Épisode 4 (Bérechit 42, 19 – 43, 15) : une composition par scène et le film « Ep4 ».
export const E4_SCENES: SceneEntry[] = [
  t(E4S00, 'Le-rappel'),
  t(E4S01, 'Le-marche-de-Yossef'),
  t(E4S02, 'Nous-sommes-coupables'),
  t(E4S03, 'Les-larmes-de-Yossef'),
  t(E4S04, 'L-argent-dans-le-sac'),
  t(E4S05, 'Le-retour-chez-Yaakov'),
  t(E4S06, 'Vous-m-avez-prive-de-mes-enfants'),
  t(E4S07, 'La-famine-continue'),
  t(E4S08, 'La-garantie-de-Yehouda'),
  t(E4S09, 'Le-cadeau-et-l-argent-double'),
  t(E4S10, 'La-priere-de-Yaakov'),
  t(E4S11, 'Le-depart-et-la-lecon'),
];
