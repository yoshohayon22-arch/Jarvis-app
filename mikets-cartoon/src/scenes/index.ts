import React from 'react';
import {Format} from '../theme';
import {S00} from './Scene00';
import {SCENE01_FRAMES, Scene01} from './Scene01';
import {S02} from './Scene02';
import {S03} from './Scene03';
import {S04} from './Scene04';
import {S05} from './Scene05';
import {S06} from './Scene06';
import {S07} from './Scene07';
import {S08} from './Scene08';
import {S09} from './Scene09';

export type SceneEntry = {id: string; title: string; Component: React.FC<{format: Format; inFilm?: boolean}>; frames: number};

const t = (sc: {id: string; Component: SceneEntry['Component']; frames: number}, title: string): SceneEntry => ({...sc, title});

export const SCENES: SceneEntry[] = [
  t(S00, 'Ouverture'),
  {id: 'S01', title: 'Ce-n-est-pas-moi', Component: Scene01, frames: SCENE01_FRAMES},
  t(S02, 'Le-reve-des-vaches'),
  t(S03, 'Le-reve-des-epis'),
  t(S04, 'Un-seul-reve'),
  t(S05, 'Abondance-puis-famine'),
  t(S06, 'Pourquoi-deux-fois'),
  t(S07, 'Le-plan-de-Yossef'),
  t(S08, 'Un-homme-comme-lui'),
  t(S09, 'Ce-qu-on-retient'),
];
